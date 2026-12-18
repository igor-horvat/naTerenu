USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportData`;
DELIMITER $$
CREATE PROCEDURE `ClubExportData`(
    IN _ExportID INT UNSIGNED
)
MyProc:BEGIN
    -- THE ROWS OF A CLUB'S EXPORT (task 26; PLAN §3.1 "members list, charges and payments, treasury entries and books, decisions,
    -- attendance as CSV, Excel and PDF in one ZIP"): every named set below is ONE PART -- a CSV file and an Excel sheet --
    -- of clubExport/clubExportParts.ts (clubExport.spec.ts holds the two together: a set without a part, or a part without a set,
    -- fails). The jobs worker calls it for a RUNNING export; the PDFs (the members list, the books, the register of decisions) and
    -- the treasury's own CSV / Excel with its attachments come from the modules' own procs, called AS THE REQUESTER.
    --   * THE REQUESTER MUST STILL BE A PRESIDENT of the club (118008): the ZIP is theirs, and the modules' procs ask again.
    --   * NEVER A CHAT TEXT (PLAN §3.1, rule 9 of §4.9): no Messages / MessageKept / reports / concerns here.
    --   * HEALTH AND CRIMINAL-RECORD DATA ONLY WHEN THE PRESIDENT ASKED FOR THEM (WithSensitive 1): the medical dates, the checks
    --     and bans, the sensitive-data log -- and THE LOOK IS LOGGED in the same call (SensitiveAccessLogAdd, action 'export',
    --     context 'export', the president as the actor: one row for the members' medical data, one for the persons' criminal-record
    --     data). Without the switch these tables are not read at all.
    --   * Members' OIBs leave as OibEnc (the club's own key: the builder opens them with memberOibScope, as the statutory list does).
    -- Codes: 118003 not a running export | 118008 the requester is no longer the president.
    -- sensitive-source: reads MedicalChecks / BackgroundChecks / ChildWorkBans only when the president asked (WithSensitive 1) and logs that look in this call (action export)
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myby INT UNSIGNED DEFAULT NULL;
    DECLARE mysens TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myplain, mybooks, myfiscal TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycount INT DEFAULT 0;
    SELECT x.`ClubID`, x.`RequestedByUserID`, x.`WithSensitive` INTO myclub, myby, mysens
        FROM `ClubExports` x WHERE x.`ExportID` = _ExportID AND x.`Status` = 'running' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118003 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, IFNULL(myby, 0), myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF mypres = 0 THEN
        SELECT 118008 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubTaxSwitchesGet`(myclub, myplain, mybooks, myfiscal);

    SELECT 'meta' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`, c.`LegalForm`,
        c.`RnoNumber`, c.`RegistryNumber`, c.`Status`, c.`Bookkeeping`, mybooks AS `OffersBooks`, mysens AS `WithSensitive`,
        x.`Kind`, x.`RequestedByName`, x.`RequestedAt`, x.`RequestedByUserID`,
        DATE_FORMAT(IFNULL((SELECT MIN(e.`EntryDate`) FROM `TreasuryEntries` e WHERE e.`ClubID` = myclub), CURDATE()), '%Y') AS `FirstTreasuryYear`
    FROM `Clubs` c INNER JOIN `ClubExports` x ON x.`ExportID` = _ExportID
    WHERE c.`ClubID` = myclub;

    -- ---- members ---------------------------------------------------------------------------------------------------------------
    SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`OibEnc`, DATE_FORMAT(m.`BirthDate`, '%Y-%m-%d') AS `BirthDate`,
        m.`Sex`, m.`Address`, m.`PostalCode`, m.`City`, DATE_FORMAT(m.`JoinedDate`, '%Y-%m-%d') AS `JoinedDate`, m.`Category`,
        DATE_FORMAT(m.`LeftDate`, '%Y-%m-%d') AS `LeftDate`, m.`LeftReason`, m.`Note`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
          WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL) AS `GroupsNow`,
        IF((m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL)
            OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))), 1, 0) AS `Claimed`,
        m.`CreatedAt`
    FROM `ClubMembers` m WHERE m.`ClubID` = myclub ORDER BY m.`MemberNo`;
    SELECT 'memberGroups' AS _set, m.`MemberNo`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, sn.`Name` AS `Season`, g.`Name` AS `GroupName`,
        DATE_FORMAT(mg.`FromDate`, '%Y-%m-%d') AS `FromDate`, DATE_FORMAT(mg.`ToDate`, '%Y-%m-%d') AS `ToDate`
    FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
        INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID`
    WHERE m.`ClubID` = myclub ORDER BY m.`MemberNo`, mg.`FromDate`;
    SELECT 'memberContacts' AS _set, m.`MemberNo`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, k.`Name`, k.`Relation`, k.`Email`, k.`Phone`, k.`IsPayer`
    FROM `MemberContacts` k INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
    WHERE m.`ClubID` = myclub ORDER BY m.`MemberNo`, k.`Ord`;
    SELECT 'consents' AS _set, m.`MemberNo`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, k.`Purpose`, k.`Given`, k.`TextVersion`,
        k.`SignedByName`, k.`SignedAs`, k.`SignedAt`, k.`Source`
    FROM `MemberConsents` k INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
    WHERE k.`ClubID` = myclub ORDER BY k.`ConsentID`;

    -- ---- the structure and the people who run it -------------------------------------------------------------------------------
    SELECT 'groups' AS _set, sn.`Name` AS `Season`, IF(sn.`IsCurrent` = 1, 1, 0) AS `IsCurrent`, g.`Name` AS `GroupName`, s.`Sport`,
        DATE_FORMAT(g.`BornFrom`, '%Y-%m-%d') AS `BornFrom`, DATE_FORMAT(g.`BornTo`, '%Y-%m-%d') AS `BornTo`, p.`Name` AS `Place`, g.`Active`,
        (SELECT COUNT(*) FROM `MemberGroups` mg WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL) AS `MembersNow`
    FROM `ClubGroups` g INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID`
        LEFT JOIN `Sections` s ON s.`SectionID` = g.`SectionID` LEFT JOIN `Places` p ON p.`PlaceID` = g.`PlaceID`
    WHERE g.`ClubID` = myclub ORDER BY sn.`StartDate`, g.`Name`;
    SELECT 'roles' AS _set, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `Person`, r.`Role`, DATE_FORMAT(r.`FromDate`, '%Y-%m-%d') AS `FromDate`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`
          INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1 WHERE gc.`ClubRoleID` = r.`ClubRoleID`) AS `Groups`
    FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
    WHERE r.`ClubID` = myclub AND r.`Active` = 1 ORDER BY FIELD(r.`Role`, 'president', 'secretary', 'treasurer', 'coach', 'team_manager'), u.`Surname`;
    SELECT 'coaches' AS _set, cp.`CoachName`, cp.`Level`, cp.`InRegister`, cp.`RegisterNumber`, cp.`Pedagogical`, cp.`MentorName`, cp.`MentorLevel`,
        cp.`LicenceNumber`, DATE_FORMAT(cp.`LicenceValidUntil`, '%Y-%m-%d') AS `LicenceValidUntil`, cp.`TrainingHours`,
        DATE_FORMAT(cp.`TrainingFrom`, '%Y-%m-%d') AS `TrainingFrom`, cp.`HasContract`, DATE_FORMAT(cp.`ContractFrom`, '%Y-%m-%d') AS `ContractFrom`, cp.`UpdatedAt`
    FROM `CoachProfiles` cp WHERE cp.`ClubID` = myclub ORDER BY cp.`CoachName`;

    -- ---- money -------------------------------------------------------------------------------------------------------------------
    SELECT 'feePlans' AS _set, f.`PlanNo`, f.`Name`, sn.`Name` AS `Season`, f.`IncomeType`, f.`AmountCents`, f.`Rhythm`, f.`Months`, f.`DueDay`,
        DATE_FORMAT(f.`OneOffDate`, '%Y-%m-%d') AS `OneOffDate`, f.`Categories`, f.`Active`, f.`Note`
    FROM `FeePlans` f LEFT JOIN `Seasons` sn ON sn.`SeasonID` = f.`SeasonID`
    WHERE f.`ClubID` = myclub ORDER BY f.`PlanNo`;
    SELECT 'feeRules' AS _set, m.`MemberNo`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, r.`Kind`, f.`Name` AS `Plan`, r.`Percent`, r.`AmountCents`,
        r.`Reason`, r.`ReasonText`, DATE_FORMAT(r.`FromDate`, '%Y-%m-%d') AS `FromDate`, DATE_FORMAT(r.`ToDate`, '%Y-%m-%d') AS `ToDate`, r.`EndedAt`
    FROM `MemberFeeRules` r INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID` LEFT JOIN `FeePlans` f ON f.`FeePlanID` = r.`FeePlanID`
    WHERE r.`ClubID` = myclub ORDER BY r.`RuleID`;
    SELECT 'charges' AS _set, ch.`ChargeID`, m.`MemberNo`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, ch.`Kind`, ch.`PlanName`, ch.`IncomeType`,
        ch.`Period`, ch.`BaseCents`, ch.`DiscountCents`, ch.`AmountCents`, ch.`PaidCents`, DATE_FORMAT(ch.`DueDate`, '%Y-%m-%d') AS `DueDate`,
        ch.`Model`, ch.`Reference`, ch.`Status`, ch.`Reason`, ch.`IssuedAt`
    FROM `Charges` ch INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
    WHERE ch.`ClubID` = myclub ORDER BY ch.`ChargeID`;
    SELECT 'payments' AS _set, p.`PaymentID`, m.`MemberNo`, TRIM(CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, ''))) AS `Member`, p.`Method`,
        p.`AmountCents`, DATE_FORMAT(p.`PaidOn`, '%Y-%m-%d') AS `PaidOn`, p.`PayerName`, p.`Status`, p.`UndoReason`,
        IF(p.`ConfirmationNo` IS NULL, '', CONCAT(p.`ConfirmationNo`, '/', p.`ConfirmationYear`)) AS `Confirmation`, p.`TransactionID`, p.`Note`, p.`TakenByName`
    FROM `Payments` p LEFT JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
    WHERE p.`ClubID` = myclub ORDER BY p.`PaymentID`;
    SELECT 'allocations' AS _set, a.`PaymentID`, a.`ChargeID`, a.`CreditChargeID`, a.`AmountCents`, a.`Status`, a.`CreatedAt`
    FROM `PaymentAllocations` a WHERE a.`ClubID` = myclub ORDER BY a.`AllocationID`;
    SELECT 'statements' AS _set, s.`StatementID`, s.`Iban`, s.`Format`, s.`FileName`, s.`StatementNo`, DATE_FORMAT(s.`FromDate`, '%Y-%m-%d') AS `FromDate`,
        DATE_FORMAT(s.`ToDate`, '%Y-%m-%d') AS `ToDate`, s.`OpeningCents`, s.`ClosingCents`, s.`CreditCents`, s.`DebitCents`, s.`LinesInFile`, s.`ImportedAt`
    FROM `BankStatements` s WHERE s.`ClubID` = myclub ORDER BY s.`StatementID`;
    SELECT 'statementLines' AS _set, t.`TransactionID`, t.`StatementID`, DATE_FORMAT(t.`BookingDate`, '%Y-%m-%d') AS `BookingDate`, t.`Direction`,
        t.`AmountCents`, t.`PartyName`, t.`PartyIban`, t.`Model`, t.`Reference`, t.`Description`, t.`Status`, t.`PaymentID`, t.`NotFeeType`, t.`Note`
    FROM `BankTransactions` t WHERE t.`ClubID` = myclub ORDER BY t.`StatementID`, t.`TransactionID`;

    -- ---- the team's week -------------------------------------------------------------------------------------------------------
    SELECT 'events' AS _set, e.`EventID`, e.`Kind`, e.`Title`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
          WHERE eg.`EventID` = e.`EventID`) AS `Groups`,
        IFNULL(p.`Name`, e.`PlaceText`) AS `Place`, DATE_FORMAT(e.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`,
        DATE_FORMAT(e.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, e.`RepeatDays`, DATE_FORMAT(e.`RepeatUntil`, '%Y-%m-%d') AS `RepeatUntil`,
        e.`Opponent`, e.`Note`, e.`CancelledAt`, e.`CancelReason`
    FROM `Events` e LEFT JOIN `Places` p ON p.`PlaceID` = e.`PlaceID`
    WHERE e.`ClubID` = myclub AND e.`DeletedAt` IS NULL ORDER BY e.`StartLocal`, e.`EventID`;
    SELECT 'eventChanges' AS _set, x.`EventID`, DATE_FORMAT(x.`OccurDate`, '%Y-%m-%d') AS `OccurDate`, x.`Cancelled`, x.`CancelReason`,
        DATE_FORMAT(x.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(x.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
        IFNULL(p.`Name`, x.`PlaceText`) AS `Place`, x.`Note`, x.`ChangedAt`
    FROM `EventExceptions` x INNER JOIN `Events` e ON e.`EventID` = x.`EventID` LEFT JOIN `Places` p ON p.`PlaceID` = x.`PlaceID`
    WHERE e.`ClubID` = myclub ORDER BY x.`EventID`, x.`OccurDate`;
    SELECT 'attendance' AS _set, a.`EventID`, e.`Title`, DATE_FORMAT(a.`OccurDate`, '%Y-%m-%d') AS `OccurDate`, g.`Name` AS `GroupName`, a.`Kind`,
        m.`MemberNo`, IF(a.`Kind` = 'coach', a.`CoachName`, TRIM(CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, '')))) AS `Person`,
        a.`Status`, a.`Reason`, a.`Guest`, a.`MarkedAt`
    FROM `Attendance` a INNER JOIN `Events` e ON e.`EventID` = a.`EventID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = a.`MemberID` LEFT JOIN `ClubGroups` g ON g.`GroupID` = a.`GroupID`
    WHERE a.`ClubID` = myclub ORDER BY a.`OccurDate`, a.`EventID`, a.`Kind`, m.`MemberNo`;

    -- ---- what the club said and decided --------------------------------------------------------------------------------------
    SELECT 'announcements' AS _set, a.`AnnouncementID`, a.`Title`, a.`Body`, a.`Scope`, a.`IsImportant`, a.`AuthorName`, a.`AuthorRole`, a.`SentAt`,
        a.`RecipientCount`, (SELECT COUNT(*) FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = a.`AnnouncementID` AND r.`SeenAt` IS NOT NULL) AS `SeenCount`,
        a.`CorrectedAt`, a.`WithdrawnAt`, a.`WithdrawReason`
    FROM `ClubAnnouncements` a WHERE a.`ClubID` = myclub ORDER BY a.`AnnouncementID`;
    SELECT 'polls' AS _set, p.`PollID`, p.`Question`, p.`Scope`, p.`Multiple`, p.`Anonymous`, p.`AuthorName`, p.`CreatedAt`, p.`ClosesAt`, p.`ClosedAt`,
        p.`RecipientCount`, (SELECT COUNT(*) FROM `PollRecipients` r WHERE r.`PollID` = p.`PollID` AND r.`AnsweredAt` IS NOT NULL) AS `Answered`
    FROM `Polls` p WHERE p.`ClubID` = myclub ORDER BY p.`PollID`;
    -- the tally per option only: who chose what is not the club's record (an anonymous poll stores no link anyway)
    SELECT 'pollResults' AS _set, o.`PollID`, p.`Question`, o.`Sort`, o.`Label`, o.`Votes`
    FROM `PollOptions` o INNER JOIN `Polls` p ON p.`PollID` = o.`PollID`
    WHERE p.`ClubID` = myclub ORDER BY o.`PollID`, o.`Sort`;

    -- ---- the stored files the ZIP carries (the treasury's attachments come with its own export) --------------------------------
    SELECT 'files' AS _set, 'decision' AS `Kind`, f.`DecisionID` AS `RefID`, CONCAT(d.`Number`, '-', d.`Year`) AS `Label`, f.`FileName`, f.`S3Key`,
        DATE_FORMAT(f.`AddedAt`, '%Y-%m-%d') AS `Day`
    FROM `DecisionFiles` f INNER JOIN `Decisions` d ON d.`DecisionID` = f.`DecisionID` WHERE d.`ClubID` = myclub
    UNION ALL
    SELECT 'files', 'announcement', f.`AnnouncementID`, CAST(f.`AnnouncementID` AS CHAR), f.`FileName`, f.`S3Key`, DATE_FORMAT(f.`CreatedAt`, '%Y-%m-%d')
    FROM `ClubAnnouncementFiles` f INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = f.`AnnouncementID` WHERE a.`ClubID` = myclub;

    -- ---- health and criminal-record data: ONLY WHEN THE PRESIDENT ASKED, AND LOGGED --------------------------------------------
    IF mysens = 1 THEN
        SELECT COUNT(*) INTO mycount FROM `MedicalChecks` c WHERE c.`ClubID` = myclub;
        IF mycount > 0 THEN
            CALL `SensitiveSubjectsReset`();
            INSERT IGNORE INTO `tmpSensSubjects` (`MemberID`) SELECT c.`MemberID` FROM `MedicalChecks` c WHERE c.`ClubID` = myclub;
            CALL `SensitiveAccessLogAdd`(myclub, myby, 'president', 'medical', 'export', 'export', NULL, NULL, NULL, NULL);
        END IF;
        SELECT COUNT(*) INTO mycount FROM (SELECT b.`UserID` FROM `BackgroundChecks` b WHERE b.`ClubID` = myclub
                                           UNION ALL SELECT w.`UserID` FROM `ChildWorkBans` w WHERE w.`ClubID` = myclub) z;
        IF mycount > 0 THEN
            CALL `SensitiveSubjectsReset`();
            INSERT IGNORE INTO `tmpSensPersons` (`PersonID`)
                SELECT p.`PersonID` FROM `BackgroundChecks` b INNER JOIN `Persons` p ON p.`UserID` = b.`UserID` WHERE b.`ClubID` = myclub;
            INSERT IGNORE INTO `tmpSensPersons` (`PersonID`)
                SELECT p.`PersonID` FROM `ChildWorkBans` w INNER JOIN `Persons` p ON p.`UserID` = w.`UserID` WHERE w.`ClubID` = myclub;
            CALL `SensitiveAccessLogAdd`(myclub, myby, 'president', 'background', 'export', 'export', NULL, NULL, NULL, NULL);
        END IF;
        SELECT 'medicalChecks' AS _set, m.`MemberNo`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, DATE_FORMAT(c.`ExamDate`, '%Y-%m-%d') AS `ExamDate`,
            DATE_FORMAT(c.`FitUntil`, '%Y-%m-%d') AS `FitUntil`, c.`IntervalMonths`, c.`GuardianConsent`, c.`EnteredBy`, c.`EnteredByName`, c.`EnteredAt`,
            c.`ConfirmedByName`, c.`ConfirmedAt`
        FROM `MedicalChecks` c INNER JOIN `ClubMembers` m ON m.`MemberID` = c.`MemberID`
        WHERE c.`ClubID` = myclub ORDER BY m.`MemberNo`, c.`ExamDate`;
        SELECT 'backgroundChecks' AS _set, b.`PersonName`, DATE_FORMAT(b.`ConsentOn`, '%Y-%m-%d') AS `ConsentOn`, DATE_FORMAT(b.`RequestedOn`, '%Y-%m-%d') AS `RequestedOn`,
            DATE_FORMAT(b.`IssuedOn`, '%Y-%m-%d') AS `IssuedOn`, b.`Clear`, DATE_FORMAT(b.`NextCheckOn`, '%Y-%m-%d') AS `NextCheckOn`, b.`EnteredByName`, b.`EnteredAt`
        FROM `BackgroundChecks` b WHERE b.`ClubID` = myclub ORDER BY b.`PersonName`, b.`BackgroundCheckID`;
        SELECT 'childWorkBans' AS _set, w.`PersonName`, w.`Kind`, DATE_FORMAT(w.`FromDate`, '%Y-%m-%d') AS `FromDate`, DATE_FORMAT(w.`RemovedOn`, '%Y-%m-%d') AS `RemovedOn`,
            DATE_FORMAT(w.`ConvictionOn`, '%Y-%m-%d') AS `ConvictionOn`, w.`ContractStep`, DATE_FORMAT(w.`ContractDoneOn`, '%Y-%m-%d') AS `ContractDoneOn`,
            w.`OfficeStep`, DATE_FORMAT(w.`OfficeDoneOn`, '%Y-%m-%d') AS `OfficeDoneOn`, w.`LiftedAt`, w.`LiftReason`
        FROM `ChildWorkBans` w WHERE w.`ClubID` = myclub ORDER BY w.`BanID`;
        SELECT 'sensitiveLog' AS _set, l.`At`, l.`ByName`, l.`ByRole`, l.`Kind`, l.`Action`, l.`Context`, l.`Subjects`, l.`App`
        FROM `SensitiveAccessLog` l WHERE l.`ClubID` = myclub ORDER BY l.`LogID`;
    END IF;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
