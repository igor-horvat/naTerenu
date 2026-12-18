USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubSupportGet`;
DELIMITER $$
CREATE PROCEDURE `AdminClubSupportGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN'S SUPPORT VIEW OF A CLUB (task 26; PLAN §2.1 "our admin ... never sees health or criminal-record data, chat texts or
    -- OIBs: a read-only support view of a club hides them", §5.8): what the club's board would see, to help it -- READ ONLY, and EVERY
    -- OPENING AUDITED by the API ('club.support-view', AuditService.runAudited, refusals too).
    -- WHAT IT NEVER CARRIES, by construction (clubExit.spec.ts reads this file; the DB spec reads its JSON):
    --   * no MedicalChecks, BackgroundChecks, ChildWorkBans, SensitiveAccessLog, Obligations (bin/CheckSensitiveProcs.sh: our admin's
    --     procs never touch them);
    --   * no OIB of a person (OibEnc / OibHash / PartnerOib*: only "has one" as a count); the club's own OIB is public register data;
    --   * no chat text and no conversation title or person: the chat as AdminClubChatCounts' counts; no report, concern or kept copy;
    --   * no contact of a member or a guardian (addresses, e-mails, phones of persons), no answer of a person in a poll.
    -- Our admin (Role 0) only (115203); 117001 no such club.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myfound INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT u.`Role` INTO mysysrole FROM `Users` u WHERE u.`UserID` = _AdminUserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myfound FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;

    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName`, c.`LegalName`, c.`Oib` AS `ClubOib`, c.`City`, c.`LegalForm`, c.`Bookkeeping`, c.`Status`,
        c.`StatusAt`, c.`PlanID`, c.`PublicPage`, c.`CreatedAt`
    FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'counts' AS _set,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL) AS `MembersNow`,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND m.`LeftDate` IS NOT NULL) AS `MembersLeft`,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL AND m.`OibHash` IS NULL) AS `MembersWithoutOib`,
        (SELECT COUNT(*) FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Active` = 1) AS `Roles`,
        (SELECT COUNT(*) FROM `Charges` ch WHERE ch.`ClubID` = _ClubID AND ch.`Status` IN ('open', 'partly')) AS `ChargesOpen`,
        (SELECT COUNT(*) FROM `Payments` p WHERE p.`ClubID` = _ClubID AND p.`Status` = 'active') AS `Payments`,
        (SELECT COUNT(*) FROM `BankStatements` s WHERE s.`ClubID` = _ClubID) AS `Statements`,
        (SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`ClubID` = _ClubID) AS `TreasuryEntries`,
        (SELECT COUNT(*) FROM `Events` e WHERE e.`ClubID` = _ClubID AND e.`DeletedAt` IS NULL) AS `Events`,
        (SELECT COUNT(DISTINCT a.`EventID`, a.`OccurDate`) FROM `Attendance` a WHERE a.`ClubID` = _ClubID) AS `AttendanceSheets`,
        (SELECT COUNT(*) FROM `ClubAnnouncements` a WHERE a.`ClubID` = _ClubID) AS `Announcements`,
        (SELECT COUNT(*) FROM `Polls` p WHERE p.`ClubID` = _ClubID) AS `Polls`,
        (SELECT COUNT(*) FROM `Decisions` d WHERE d.`ClubID` = _ClubID) AS `Decisions`,
        (SELECT COUNT(*) FROM `MemberConsents` k WHERE k.`ClubID` = _ClubID) AS `ConsentRows`;
    SELECT 'roles' AS _set, r.`ClubRoleID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `Person`, r.`Role`, DATE_FORMAT(r.`FromDate`, '%Y-%m-%d') AS `FromDate`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`
          INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1 WHERE gc.`ClubRoleID` = r.`ClubRoleID`) AS `Groups`
    FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
    WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 ORDER BY FIELD(r.`Role`, 'president', 'secretary', 'treasurer', 'coach', 'team_manager'), u.`Surname`;
    SELECT 'groups' AS _set, g.`GroupID`, sn.`Name` AS `Season`, sn.`IsCurrent`, g.`Name` AS `GroupName`, g.`Active`,
        (SELECT COUNT(*) FROM `MemberGroups` mg WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL) AS `MembersNow`
    FROM `ClubGroups` g INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID`
    WHERE g.`ClubID` = _ClubID ORDER BY sn.`StartDate` DESC, g.`Name`;
    -- the members as the list shows them, without the OIB, the address, the contacts, the note
    SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, YEAR(m.`BirthDate`) AS `BirthYear`, m.`Category`,
        DATE_FORMAT(m.`JoinedDate`, '%Y-%m-%d') AS `JoinedDate`, DATE_FORMAT(m.`LeftDate`, '%Y-%m-%d') AS `LeftDate`,
        IF(m.`OibHash` IS NULL, 0, 1) AS `HasOib`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
          WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL) AS `GroupsNow`,
        IF((m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL)
            OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))), 1, 0) AS `Claimed`
    FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID ORDER BY m.`MemberNo`;
    SELECT 'feePlans' AS _set, f.`PlanNo`, f.`Name`, f.`IncomeType`, f.`AmountCents`, f.`Rhythm`, f.`Active` FROM `FeePlans` f
        WHERE f.`ClubID` = _ClubID ORDER BY f.`PlanNo`;
    SELECT 'chargeRuns' AS _set, r.`RunID`, r.`Period`, r.`Status`, r.`Lines`, r.`TotalCents`, r.`IssuedAt` FROM `ChargeRuns` r
        WHERE r.`ClubID` = _ClubID ORDER BY r.`Period` DESC, r.`RunID` DESC LIMIT 24;
    SELECT 'chargesByStatus' AS _set, ch.`Status`, COUNT(*) AS `Charges`, CAST(SUM(ch.`AmountCents`) AS UNSIGNED) AS `AmountCents`,
        CAST(SUM(ch.`PaidCents`) AS UNSIGNED) AS `PaidCents`
    FROM `Charges` ch WHERE ch.`ClubID` = _ClubID GROUP BY ch.`Status` ORDER BY ch.`Status`;
    SELECT 'payments' AS _set, p.`PaymentID`, DATE_FORMAT(p.`PaidOn`, '%Y-%m-%d') AS `PaidOn`, p.`Method`, p.`AmountCents`, p.`Status`,
        m.`MemberNo`, TRIM(CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, ''))) AS `Member`
    FROM `Payments` p LEFT JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
    WHERE p.`ClubID` = _ClubID ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC LIMIT 30;
    SELECT 'statements' AS _set, s.`StatementID`, s.`Format`, s.`FileName`, DATE_FORMAT(s.`FromDate`, '%Y-%m-%d') AS `FromDate`,
        DATE_FORMAT(s.`ToDate`, '%Y-%m-%d') AS `ToDate`, s.`LinesInFile`, s.`ImportedAt`,
        (SELECT COUNT(*) FROM `BankTransactions` t WHERE t.`StatementID` = s.`StatementID` AND t.`Status` = 'matched') AS `Matched`,
        (SELECT COUNT(*) FROM `BankTransactions` t WHERE t.`StatementID` = s.`StatementID` AND t.`Status` IN ('suggested', 'unmatched')) AS `Open`
    FROM `BankStatements` s WHERE s.`ClubID` = _ClubID ORDER BY s.`StatementID` DESC LIMIT 24;
    SELECT 'events' AS _set, e.`EventID`, e.`Kind`, e.`Title`, DATE_FORMAT(e.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, e.`RepeatDays`,
        DATE_FORMAT(e.`RepeatUntil`, '%Y-%m-%d') AS `RepeatUntil`, IF(e.`CancelledAt` IS NULL, 0, 1) AS `Cancelled`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
          WHERE eg.`EventID` = e.`EventID`) AS `Groups`
    FROM `Events` e WHERE e.`ClubID` = _ClubID AND e.`DeletedAt` IS NULL
      AND (e.`RepeatUntil` >= CURDATE() OR e.`StartLocal` >= CURDATE() - INTERVAL 30 DAY)
    ORDER BY e.`StartLocal` LIMIT 50;
    SELECT 'attendance' AS _set, g.`Name` AS `GroupName`, COUNT(DISTINCT a.`EventID`, a.`OccurDate`) AS `Sheets30`,
        CAST(SUM(a.`Kind` = 'member' AND a.`Status` = 'present') AS UNSIGNED) AS `Present30`
    FROM `Attendance` a LEFT JOIN `ClubGroups` g ON g.`GroupID` = a.`GroupID`
    WHERE a.`ClubID` = _ClubID AND a.`OccurDate` >= CURDATE() - INTERVAL 30 DAY
    GROUP BY g.`Name` ORDER BY g.`Name`;
    -- the chat as counts only (AdminClubChatCounts' rule: no text, no name, no title, no person)
    SELECT 'chat' AS _set,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID) AS `Conversations`,
        (SELECT COUNT(*) FROM `ConversationMembers` cm INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID`
          WHERE c.`ClubID` = _ClubID AND cm.`LeftAt` IS NULL) AS `Members`,
        (SELECT COUNT(*) FROM `Messages` m WHERE m.`ClubID` = _ClubID AND m.`Kind` <> 'system') AS `Messages`,
        (SELECT MAX(m.`SentAt`) FROM `Messages` m WHERE m.`ClubID` = _ClubID) AS `LastMessageAt`;
    SELECT 'announcements' AS _set, a.`AnnouncementID`, a.`Title`, a.`Scope`, a.`IsImportant`, a.`SentAt`, a.`RecipientCount`,
        (SELECT COUNT(*) FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = a.`AnnouncementID` AND r.`SeenAt` IS NOT NULL) AS `SeenCount`,
        IF(a.`WithdrawnAt` IS NULL, 0, 1) AS `Withdrawn`
    FROM `ClubAnnouncements` a WHERE a.`ClubID` = _ClubID ORDER BY a.`AnnouncementID` DESC LIMIT 30;
    -- no answer and no count of answers (glas.spec.ts: no Admin* proc reads PollAnswers / PollRecipients)
    SELECT 'polls' AS _set, p.`PollID`, p.`Question`, p.`Anonymous`, p.`CreatedAt`, p.`ClosedAt`, p.`RecipientCount`
    FROM `Polls` p WHERE p.`ClubID` = _ClubID ORDER BY p.`PollID` DESC LIMIT 30;
    SELECT 'decisions' AS _set, d.`DecisionID`, CONCAT(d.`Number`, '/', d.`Year`) AS `Number`, d.`Body` AS `DecisionBody`, DATE_FORMAT(d.`SessionDate`, '%Y-%m-%d') AS `SessionDate`,
        d.`Title`, d.`Visibility`
    FROM `Decisions` d WHERE d.`ClubID` = _ClubID ORDER BY d.`Year` DESC, d.`Number` DESC LIMIT 30;
    SELECT 'consents' AS _set, k.`Purpose`, CAST(SUM(k.`Given` = 1) AS UNSIGNED) AS `GivenRows`, CAST(SUM(k.`Given` = 0) AS UNSIGNED) AS `RefusedRows`
    FROM `MemberConsents` k WHERE k.`ClubID` = _ClubID GROUP BY k.`Purpose` ORDER BY k.`Purpose`;
    SELECT 'imports' AS _set, b.`BatchID`, b.`Status`, b.`RowsTotal`, b.`RowsNew`, b.`RowsChanged`, b.`RowsWrong`, b.`CreatedAt`, b.`AppliedAt`
    FROM `ImportBatches` b WHERE b.`ClubID` = _ClubID ORDER BY b.`BatchID` DESC LIMIT 10;
    SELECT 'exports' AS _set, x.`ExportID`, x.`Kind`, x.`WithSensitive`, x.`Status`, x.`RequestedAt`, x.`ReadyAt`, x.`ExpiresAt`, x.`SizeBytes`, x.`Downloads`
    FROM `ClubExports` x WHERE x.`ClubID` = _ClubID ORDER BY x.`ExportID` DESC LIMIT 10;
    SELECT 'closure' AS _set, k.`ClosureID`, k.`Status`, k.`Reason`, k.`AskedByName`, k.`AskedAt`, k.`ExportID`, x.`Status` AS `ExportStatus`,
        k.`WithdrawnAt`, k.`ClosedAt`
    FROM `ClubClosures` k LEFT JOIN `ClubExports` x ON x.`ExportID` = k.`ExportID`
    WHERE k.`ClubID` = _ClubID ORDER BY k.`ClosureID` DESC LIMIT 1;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
