USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ObligationsFill`;
DELIMITER $$
CREATE PROCEDURE `ObligationsFill`(
    IN  _ClubID   INT UNSIGNED,
    IN  _Day      DATE,              -- Zagreb's day it is for (NULL = today)
    OUT _Opened   INT,               -- rows raised (new) or raised again (resolved -> open)
    OUT _Resolved INT                -- data rows the data no longer shows (open -> resolved)
)
MyProc:BEGIN
    -- sensitive-exempt: the daily job (and the board's "Osvježite") WRITES the obligations -- a member's name with the day a certificate ran out or was due, a person's name with "no / an expired check" -- and returns nothing; nobody looks here: ClubObligationsList logs every look at such a row, ClubTodayGet shows counts only
    -- THE OBLIGATIONS LIST'S ONE WRITER OF NEW ROWS (PLAN §4.16, §5.10, §5.11; task 25), for ONE ACTIVE club as of a day (a club
    -- in requested / setup / paused / closed: nothing). IDEMPOTENT: it works out what the club owes NOW into tmpObWant (Kind, ObKey,
    -- subject, Detail, DueDate) and merges -- a new (Kind, ObKey) is a new open row; a known one gets its name / detail / due again
    -- (its Status kept: a done or dismissed one stays so); a RESOLVED one that shows again is open again; an OPEN DATA row the data
    -- no longer shows is RESOLVED (calendar rows never resolve by themselves: the board marks them). A second run of the same day
    -- changes nothing.
    -- FROM THE DATA (Source data):
    --   medical_missing   a current member IN A GROUP with no exam (MedicalStatusFill 'missing'; due = the joining day + 1 month, the grace)
    --   medical_expired   a current member in a group whose last certificate ran out ('expired'; due = its "fit until")
    --   coach_register    a coach not in the Registar stručnih kadrova (CoachWarningsFill notInRegister; 'unknown' = not entered)
    --   coach_licence     a coach's licence runs out within 60 days or ran out (CoachWarningsFill licence; due = valid until)
    --   background_check  a person who needs a posebno uvjerenje (BackgroundStatusFill, not 'former') with none (missing), one
    --                     run out (expired) or due again within 30 days (due); due = the next check's day
    --   ban_step          an open step of a CONVICTION's ban (ChildWorkBans, not lifted): removed (+3) / contract (+8) / office (+30)
    --   member_data       a current member with no OIB or no date of birth ('oib' | 'birth' | 'oib,birth')
    --   statement_old     a club with an active bank account and no statement ever ('none') or the last one more than 10 days
    --                     before the day ('old', due = that import + 10 days) -- task 15's stop, worked out the same way
    -- FROM THE CALENDAR OF THE LAW (Source calendar; REMINDERS ONLY), each only once its due day is on or after the day the club
    -- was created (a duty that fell due before the club was on the platform is not raised):
    --   annual_report     the year's financial report: 31.12. + 60 days, moved to the next working day (2025's: 2.3.2026),
    --                     raised LeadDays (120) before; udruga / ustanova only (the codebook's LegalForms)
    --   volunteers_report the volunteers' report: 31.3. of the next year (moved likewise), raised 120 days before
    --   assembly_minutes  an ASSEMBLY's session in the register of decisions (Decisions.Body 'assembly') within the last 90 days:
    --                     the minutes go to the registry office -- the Zakon (čl. 19) sets NO deadline: DueDate NULL
    --   registry_change   a day's changes of the name, the address or the president (ClubRegisterChanges): + 60 days (moved)
    --   rno_change        the same day's changes: the 7th working day after (HrWorkdayShift)
    --   aed_first_aid     the AED and first-aid duty from about 26.3.2028, raised 540 days before
    -- Kinds that do not apply to the club's legal form (ObligationKinds.LegalForms) are dropped before the merge. Internal: no
    -- result set, no transaction of its own (the caller's: ObligationsRun per club, ClubObligationsRefresh).
    DECLARE myday DATE DEFAULT IFNULL(_Day, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myform VARCHAR(10) DEFAULT '';
    DECLARE mycreated DATE DEFAULT NULL;
    DECLARE mylast DATE DEFAULT NULL;
    DECLARE myaccounts INT DEFAULT 0;
    DECLARE myyear, myy INT DEFAULT 0;
    DECLARE mylead INT DEFAULT 0;
    DECLARE mydue DATE DEFAULT NULL;
    DECLARE mychday DATE DEFAULT NULL;
    DECLARE myfields VARCHAR(60) DEFAULT '';
    DECLARE mydone TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT x.`ChangedOn`, LEFT(GROUP_CONCAT(DISTINCT x.`Field` ORDER BY x.`Field` SEPARATOR ','), 60)
        FROM `ClubRegisterChanges` x
        WHERE x.`ClubID` = _ClubID AND x.`ChangedOn` <= myday AND x.`ChangedOn` > myday - INTERVAL 365 DAY
        GROUP BY x.`ChangedOn`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Opened = 0, _Resolved = 0;
    SELECT c.`Status`, c.`LegalForm`, DATE(c.`CreatedAt`) INTO mystatus, myform, mycreated FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SET mydone = 0;
    IF IFNULL(mystatus, '') <> 'active' THEN
        LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpObWant`;
    CREATE TEMPORARY TABLE `tmpObWant` (
        `Kind`        VARCHAR(30) NOT NULL,
        `ObKey`       VARCHAR(80) NOT NULL,
        `MemberID`    INT UNSIGNED NULL,
        `UserID`      INT UNSIGNED NULL,
        `PersonID`    INT UNSIGNED NULL,
        `SubjectName` VARCHAR(101) NOT NULL DEFAULT '',
        `Detail`      VARCHAR(60) NOT NULL DEFAULT '',
        `DueDate`     DATE NULL,
        PRIMARY KEY (`Kind`, `ObKey`)
    ) ENGINE=MEMORY DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    -- ---- 1. medical certificates: the current members WHO TRAIN -- an open stay in a current, active group (Zakon o sportu čl. 15:
    --         the certificate is the athlete's; a board member or a supporting member with no group owes none). The medical LIST
    --         (task 20) shows every current member; the obligation is the law's duty only.
    CALL `MedicalMembersReset`();
    INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
        SELECT DISTINCT m.`MemberID` FROM `ClubMembers` m
        INNER JOIN `MemberGroups` mg ON mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL
        INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` AND g.`Active` = 1
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > myday);
    CALL `MedicalStatusFill`(_ClubID, myday);
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `MemberID`, `PersonID`, `SubjectName`, `DueDate`)
        SELECT 'medical_missing', CONCAT('m:', t.`MemberID`), t.`MemberID`, m.`PersonID`, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101), t.`DueBy`
        FROM `tmpMedStatus` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        WHERE t.`Status` = 'missing';
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `MemberID`, `PersonID`, `SubjectName`, `DueDate`)
        SELECT 'medical_expired', CONCAT('m:', t.`MemberID`, '|', DATE_FORMAT(t.`FitUntil`, '%Y-%m-%d')), t.`MemberID`, m.`PersonID`,
               LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101), t.`FitUntil`
        FROM `tmpMedStatus` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        WHERE t.`Status` = 'expired';

    -- ---- 2. the coach register (CoachWarningsFill: the one place of the four warnings) ------------------------------------------
    CALL `CoachWarningsFill`(_ClubID, myday);
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `UserID`, `PersonID`, `SubjectName`, `Detail`)
        SELECT 'coach_register', CONCAT('u:', w.`UserID`), w.`UserID`, (SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = w.`UserID` LIMIT 1),
               LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101), IF(MAX(w.`Unknown`) = 1, 'unknown', 'no')
        FROM `tmpCoachWarnings` w INNER JOIN `Users` u ON u.`UserID` = w.`UserID`
        WHERE w.`Kind` = 'notInRegister'
        GROUP BY w.`UserID`, u.`Name`, u.`Surname`;
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `UserID`, `PersonID`, `SubjectName`, `DueDate`)
        SELECT 'coach_licence', CONCAT('u:', w.`UserID`, '|', DATE_FORMAT(myday + INTERVAL MIN(w.`DaysLeft`) DAY, '%Y-%m-%d')), w.`UserID`,
               (SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = w.`UserID` LIMIT 1),
               LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101), myday + INTERVAL MIN(w.`DaysLeft`) DAY
        FROM `tmpCoachWarnings` w INNER JOIN `Users` u ON u.`UserID` = w.`UserID`
        WHERE w.`Kind` = 'licence' AND w.`DaysLeft` IS NOT NULL
        GROUP BY w.`UserID`, u.`Name`, u.`Surname`;

    -- ---- 3. criminal-record checks (BackgroundStatusFill) and the steps of a conviction ------------------------------------------
    CALL `BackgroundStatusFill`(_ClubID, myday);
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `UserID`, `PersonID`, `SubjectName`, `Detail`, `DueDate`)
        SELECT 'background_check', CONCAT('p:', t.`UserID`, '|', IFNULL(DATE_FORMAT(t.`NextCheckOn`, '%Y-%m-%d'), '-')), t.`UserID`,
               (SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = t.`UserID` LIMIT 1),
               LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101), t.`Status`, t.`NextCheckOn`
        FROM `tmpBgStatus` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        WHERE t.`Why` <> 'former' AND t.`Status` IN ('missing', 'expired', 'due');
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `UserID`, `PersonID`, `SubjectName`, `Detail`, `DueDate`)
        SELECT 'ban_step', CONCAT('b:', b.`BanID`, ':', s.`Step`), b.`UserID`, (SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = b.`UserID` LIMIT 1),
               b.`PersonName`, s.`Step`, s.`Due`
        FROM `ChildWorkBans` b
        INNER JOIN (
            SELECT x.`BanID`, 'removed' AS `Step`, x.`RemovedBy` AS `Due` FROM `ChildWorkBans` x
                WHERE x.`ClubID` = _ClubID AND x.`LiftedAt` IS NULL AND x.`Kind` = 'conviction' AND x.`RemovedOn` IS NULL AND x.`RemovedBy` IS NOT NULL
            UNION ALL
            SELECT x.`BanID`, 'contract', x.`ContractBy` FROM `ChildWorkBans` x
                WHERE x.`ClubID` = _ClubID AND x.`LiftedAt` IS NULL AND x.`Kind` = 'conviction' AND x.`ContractStep` = 'open'
            UNION ALL
            SELECT x.`BanID`, 'office', x.`OfficeBy` FROM `ChildWorkBans` x
                WHERE x.`ClubID` = _ClubID AND x.`LiftedAt` IS NULL AND x.`Kind` = 'conviction' AND x.`OfficeStep` = 'open'
        ) s ON s.`BanID` = b.`BanID`;

    -- ---- 4. the members list's data (Zakon o udrugama čl. 12) -------------------------------------------------------------------
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `MemberID`, `PersonID`, `SubjectName`, `Detail`)
        SELECT 'member_data', CONCAT('m:', m.`MemberID`), m.`MemberID`, m.`PersonID`, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101),
               CONCAT_WS(',', IF(m.`OibHash` IS NULL, 'oib', NULL), IF(m.`BirthDate` IS NULL, 'birth', NULL))
        FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > myday) AND (m.`OibHash` IS NULL OR m.`BirthDate` IS NULL);

    -- ---- 5. the bank statement (task 15's stop, the same rule) ------------------------------------------------------------------
    SET myaccounts = (SELECT COUNT(*) FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID AND b.`Active` = 1);
    SET mylast = (SELECT DATE(MAX(s.`ImportedAt`)) FROM `BankStatements` s WHERE s.`ClubID` = _ClubID);
    IF myaccounts > 0 AND mylast IS NULL THEN
        INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`) VALUES ('statement_old', 'none', 'none');
    ELSEIF myaccounts > 0 AND DATEDIFF(myday, mylast) > 10 THEN
        INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`, `DueDate`)
            VALUES ('statement_old', CONCAT('last:', DATE_FORMAT(mylast, '%Y-%m-%d')), 'old', mylast + INTERVAL 10 DAY);
    END IF;

    -- ---- 6. the calendar of the law ---------------------------------------------------------------------------------------------
    SET myyear = YEAR(myday);
    SET myy = myyear - 1;
    WHILE myy <= myyear DO
        -- the year's financial report: 31.12. + 60 days, on a working day
        SET mylead = IFNULL((SELECT k.`LeadDays` FROM `ObligationKinds` k WHERE k.`Code` = 'annual_report'), 120);
        CALL `HrWorkdayShift`(MAKEDATE(myy + 1, 1) + INTERVAL 59 DAY, 0, mydue);
        IF myday >= mydue - INTERVAL mylead DAY AND mydue >= mycreated THEN
            INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`, `DueDate`) VALUES ('annual_report', CONCAT('y:', myy), CAST(myy AS CHAR), mydue);
        END IF;
        -- the volunteers' report: 31.3. of the next year, on a working day
        SET mylead = IFNULL((SELECT k.`LeadDays` FROM `ObligationKinds` k WHERE k.`Code` = 'volunteers_report'), 120);
        CALL `HrWorkdayShift`(MAKEDATE(myy + 1, 1) + INTERVAL 2 MONTH + INTERVAL 30 DAY, 0, mydue);
        IF myday >= mydue - INTERVAL mylead DAY AND mydue >= mycreated THEN
            INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`, `DueDate`) VALUES ('volunteers_report', CONCAT('y:', myy), CAST(myy AS CHAR), mydue);
        END IF;
        SET myy = myy + 1;
    END WHILE;
    -- the assembly's minutes: a session of the assembly in the register of decisions, within the last 90 days (no legal deadline)
    INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`)
        SELECT DISTINCT 'assembly_minutes', CONCAT('d:', DATE_FORMAT(d.`SessionDate`, '%Y-%m-%d')), DATE_FORMAT(d.`SessionDate`, '%Y-%m-%d')
        FROM `Decisions` d
        WHERE d.`ClubID` = _ClubID AND d.`Body` = 'assembly' AND d.`SessionDate` <= myday AND d.`SessionDate` > myday - INTERVAL 90 DAY;
    -- the registers: one registry_change and one rno_change per day of changes
    OPEN mycur;
    myloop: LOOP
        SET mydone = 0;
        FETCH mycur INTO mychday, myfields;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `HrWorkdayShift`(mychday + INTERVAL 60 DAY, 0, mydue);
        INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`, `DueDate`)
            VALUES ('registry_change', CONCAT('d:', DATE_FORMAT(mychday, '%Y-%m-%d')), IFNULL(myfields, ''), mydue);
        CALL `HrWorkdayShift`(mychday, 7, mydue);
        INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `Detail`, `DueDate`)
            VALUES ('rno_change', CONCAT('d:', DATE_FORMAT(mychday, '%Y-%m-%d')), IFNULL(myfields, ''), mydue);
    END LOOP;
    CLOSE mycur;
    -- the AED and first aid (Pravilnik NN 27/2026: about 26.3.2028)
    SET mylead = IFNULL((SELECT k.`LeadDays` FROM `ObligationKinds` k WHERE k.`Code` = 'aed_first_aid'), 540);
    IF myday >= DATE('2028-03-26') - INTERVAL mylead DAY THEN
        INSERT IGNORE INTO `tmpObWant` (`Kind`, `ObKey`, `DueDate`) VALUES ('aed_first_aid', 'aed', DATE('2028-03-26'));
    END IF;

    -- ---- what does not apply to this club's legal form goes ---------------------------------------------------------------------
    DELETE w FROM `tmpObWant` w INNER JOIN `ObligationKinds` k ON k.`Code` = w.`Kind`
        WHERE k.`LegalForms` <> '' AND FIND_IN_SET(myform, k.`LegalForms`) = 0;

    -- ---- THE MERGE --------------------------------------------------------------------------------------------------------------
    -- raised again: a resolved row the data shows again is open again (its old decision, if any, cleared)
    UPDATE `Obligations` o INNER JOIN `tmpObWant` w ON w.`Kind` = o.`Kind` AND w.`ObKey` = o.`ObKey`
        SET o.`Status` = 'open', o.`ResolvedOn` = NULL
        WHERE o.`ClubID` = _ClubID AND o.`Status` = 'resolved';
    SET _Opened = ROW_COUNT();
    -- known rows: the name, the detail and the due day as the data has them now (the Status kept)
    UPDATE `Obligations` o INNER JOIN `tmpObWant` w ON w.`Kind` = o.`Kind` AND w.`ObKey` = o.`ObKey`
        SET o.`SubjectName` = w.`SubjectName`, o.`Detail` = w.`Detail`, o.`DueDate` = w.`DueDate`, o.`LastSeenOn` = GREATEST(o.`LastSeenOn`, myday),
            o.`MemberID` = w.`MemberID`, o.`UserID` = w.`UserID`, o.`PersonID` = w.`PersonID`
        WHERE o.`ClubID` = _ClubID;
    -- new rows
    INSERT INTO `Obligations` (`ClubID`, `Kind`, `ObKey`, `Source`, `MemberID`, `UserID`, `PersonID`, `SubjectName`, `Detail`, `DueDate`,
            `Status`, `FirstSeenOn`, `LastSeenOn`)
        SELECT _ClubID, w.`Kind`, w.`ObKey`, k.`Source`, w.`MemberID`, w.`UserID`, w.`PersonID`, w.`SubjectName`, w.`Detail`, w.`DueDate`,
               'open', myday, myday
        FROM `tmpObWant` w INNER JOIN `ObligationKinds` k ON k.`Code` = w.`Kind`
        WHERE NOT EXISTS (SELECT 1 FROM `Obligations` o WHERE o.`ClubID` = _ClubID AND o.`Kind` = w.`Kind` AND o.`ObKey` = w.`ObKey`);
    SET _Opened = _Opened + ROW_COUNT();
    -- resolved: an OPEN DATA row the data no longer shows (a calendar row stays until the board decides)
    UPDATE `Obligations` o
        SET o.`Status` = 'resolved', o.`ResolvedOn` = myday
        WHERE o.`ClubID` = _ClubID AND o.`Source` = 'data' AND o.`Status` = 'open'
          AND NOT EXISTS (SELECT 1 FROM `tmpObWant` w WHERE w.`Kind` = o.`Kind` AND w.`ObKey` = o.`ObKey`);
    SET _Resolved = ROW_COUNT();
    DROP TEMPORARY TABLE IF EXISTS `tmpObWant`;
END $$

DELIMITER ;
