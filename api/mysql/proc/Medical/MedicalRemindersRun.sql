USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalRemindersRun`;
DELIMITER $$
CREATE PROCEDURE `MedicalRemindersRun`(
    IN _Day    DATE,                -- the job's day (Zagreb)
    IN _ClubID INT UNSIGNED         -- 0 = every active club (the daily step); one club = a test's run "as of" a day in SQL
)
MyProc:BEGIN
    -- sensitive-exempt: a reminder goes only to the member's own adults (own account, full guardians) about their own child; the digest carries counts, never a person
    -- THE DAILY STEP `medical` (PLAN §4.11 step 5, §5.11; task 20). A WARNING ONLY: nothing is blocked. Only ACTIVE clubs
    -- (ClubSendCheck 'parents': nothing in setup, nothing paused or closed), members who have not left.
    --   1 THE REMINDERS to the member's adults -- the member's own account and their FULL guardians (never a helper, never
    --     a typed contact) -- about the day a certificate is needed: FitUntil of the current check, or for a member with no
    --     check the joining day + 1 month (MedicalStatusFill's DueBy): d30 when 8..30 days are left, d7 when 1..7, d0 on
    --     the day (and up to 3 days late, should the job miss a day; medicalRules.ts reminderStepFor is the twin). ONCE
    --     PER STEP AND DAY (MedicalReminders, UK_MedicalReminders_Once): a new check is a new day, a new round.
    --   2 THE WEEKLY DIGEST, once per ISO week (ForDate = the week's Monday): to every SECRETARY of the club (the presidents
    --     when it has none) the club's counts, and to every COACH the counts of the members now in their groups --
    --     running out (expiring), expired, missing, entered by a parent and not confirmed -- only when one is not zero.
    --     A user who is the club's digest receiver gets no coach's digest of the same club.
    -- Each new row is an alert (medical_reminder: RefID = the member; medical_digest: RefID = the club) with the sentence
    -- in the receiver's language; the API pushes the alerts and mails the 'mails' set. Idempotent.
    -- Sets: alerts, mails [{ UserID, Email, LangID, Kind, MemberID, ClubName, MemberName, ForDate, Missing, Expiring, Expired,
    -- MissingCount, Unconfirmed, AsCoach }], summary { Reminders, Digests }.
    DECLARE myday DATE DEFAULT IFNULL(_Day, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DECLARE mymonday DATE DEFAULT NULL;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myrem, mydig INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalRemindersRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    SET mymonday = myday - INTERVAL WEEKDAY(myday) DAY;
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    -- every current member of every active club
    CALL `MedicalMembersReset`();
    INSERT INTO `tmpMedMembers` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` = 'active'
        WHERE (m.`LeftDate` IS NULL OR m.`LeftDate` > myday) AND (IFNULL(_ClubID, 0) = 0 OR m.`ClubID` = _ClubID);
    CALL `MedicalStatusFill`(0, myday);
    -- 1 the reminders due today: (member, step, the due day)
    DROP TEMPORARY TABLE IF EXISTS `tmpMedDue`;
    CREATE TEMPORARY TABLE `tmpMedDue` (
        `MemberID` INT UNSIGNED NOT NULL PRIMARY KEY, `ClubID` INT UNSIGNED NOT NULL, `Kind` VARCHAR(6) NOT NULL,
        `ForDate` DATE NOT NULL, `Missing` TINYINT UNSIGNED NOT NULL
    ) ENGINE=MEMORY;
    INSERT INTO `tmpMedDue` (`MemberID`, `ClubID`, `Kind`, `ForDate`, `Missing`)
        SELECT t.`MemberID`, t.`ClubID`,
            CASE WHEN t.`DaysLeft` BETWEEN 8 AND 30 THEN 'd30' WHEN t.`DaysLeft` BETWEEN 1 AND 7 THEN 'd7' ELSE 'd0' END,
            IFNULL(t.`FitUntil`, t.`DueBy`), IF(t.`CheckID` IS NULL, 1, 0)
        FROM `tmpMedStatus` t
        WHERE IFNULL(t.`FitUntil`, t.`DueBy`) IS NOT NULL AND t.`DaysLeft` BETWEEN -3 AND 30;
    -- who gets each: the member's own account, their full guardians
    DROP TEMPORARY TABLE IF EXISTS `tmpMedSend`;
    CREATE TEMPORARY TABLE `tmpMedSend` (
        `MemberID` INT UNSIGNED NOT NULL, `ClubID` INT UNSIGNED NOT NULL, `UserID` INT UNSIGNED NOT NULL, `Kind` VARCHAR(6) NOT NULL,
        `ForDate` DATE NOT NULL, `Missing` TINYINT UNSIGNED NOT NULL, PRIMARY KEY (`MemberID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpMedSend` (`MemberID`, `ClubID`, `UserID`, `Kind`, `ForDate`, `Missing`)
        SELECT d.`MemberID`, d.`ClubID`, p.`UserID`, d.`Kind`, d.`ForDate`, d.`Missing`
        FROM `tmpMedDue` d INNER JOIN `ClubMembers` m ON m.`MemberID` = d.`MemberID` INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE p.`UserID` IS NOT NULL;
    INSERT IGNORE INTO `tmpMedSend` (`MemberID`, `ClubID`, `UserID`, `Kind`, `ForDate`, `Missing`)
        SELECT d.`MemberID`, d.`ClubID`, g.`AdultUserID`, d.`Kind`, d.`ForDate`, d.`Missing`
        FROM `tmpMedDue` d INNER JOIN `ClubMembers` m ON m.`MemberID` = d.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full';
    -- an account that can receive, and once per step
    DELETE s FROM `tmpMedSend` s LEFT JOIN `Users` u ON u.`UserID` = s.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE u.`UserID` IS NULL;
    DELETE s FROM `tmpMedSend` s INNER JOIN `MedicalReminders` r ON r.`Kind` = s.`Kind` AND r.`ClubID` = s.`ClubID` AND r.`MemberID` = s.`MemberID`
        AND r.`UserID` = s.`UserID` AND r.`ForDate` = s.`ForDate`;
    -- 2 the weekly digest: the club's receivers (secretaries, else presidents) and each coach
    DROP TEMPORARY TABLE IF EXISTS `tmpMedDigest`;
    CREATE TEMPORARY TABLE `tmpMedDigest` (
        `ClubID` INT UNSIGNED NOT NULL, `UserID` INT UNSIGNED NOT NULL, `AsCoach` TINYINT UNSIGNED NOT NULL,
        `Expiring` INT NOT NULL DEFAULT 0, `Expired` INT NOT NULL DEFAULT 0, `Missing` INT NOT NULL DEFAULT 0, `Unconfirmed` INT NOT NULL DEFAULT 0,
        PRIMARY KEY (`ClubID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpMedDigest` (`ClubID`, `UserID`, `AsCoach`)
        SELECT r.`ClubID`, r.`UserID`, 0 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID` AND c.`Status` = 'active'
        WHERE r.`Active` = 1 AND r.`Role` = 'secretary';
    INSERT IGNORE INTO `tmpMedDigest` (`ClubID`, `UserID`, `AsCoach`)
        SELECT r.`ClubID`, r.`UserID`, 0 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID` AND c.`Status` = 'active'
        WHERE r.`Active` = 1 AND r.`Role` = 'president'
          AND NOT EXISTS (SELECT 1 FROM `ClubRoles` r2 WHERE r2.`ClubID` = r.`ClubID` AND r2.`Active` = 1 AND r2.`Role` = 'secretary');
    INSERT IGNORE INTO `tmpMedDigest` (`ClubID`, `UserID`, `AsCoach`)
        SELECT DISTINCT r.`ClubID`, r.`UserID`, 1 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID` AND c.`Status` = 'active'
        WHERE r.`Active` = 1 AND r.`Role` = 'coach';
    -- (counted into their own temporary tables first: a temporary table is opened once per statement)
    DROP TEMPORARY TABLE IF EXISTS `tmpMedClubCounts`;
    CREATE TEMPORARY TABLE `tmpMedClubCounts` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY, `Expiring` INT NOT NULL, `Expired` INT NOT NULL,
        `Missing` INT NOT NULL, `Unconfirmed` INT NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpMedClubCounts` (`ClubID`, `Expiring`, `Expired`, `Missing`, `Unconfirmed`)
        SELECT t.`ClubID`, SUM(t.`Status` = 'expiring'), SUM(t.`Status` = 'expired'), SUM(t.`Status` = 'missing'), SUM(t.`Unconfirmed` = 1)
        FROM `tmpMedStatus` t GROUP BY t.`ClubID`;
    UPDATE `tmpMedDigest` d INNER JOIN `tmpMedClubCounts` k ON k.`ClubID` = d.`ClubID`
        SET d.`Expiring` = k.`Expiring`, d.`Expired` = k.`Expired`, d.`Missing` = k.`Missing`, d.`Unconfirmed` = k.`Unconfirmed`
        WHERE d.`AsCoach` = 0;
    -- a coach: the members now in the current groups their coach role covers
    DROP TEMPORARY TABLE IF EXISTS `tmpMedCoachMembers`;
    CREATE TEMPORARY TABLE `tmpMedCoachMembers` (`ClubID` INT UNSIGNED NOT NULL, `UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL,
        PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpMedCoachMembers` (`ClubID`, `UserID`, `MemberID`)
        SELECT r.`ClubID`, r.`UserID`, mg.`MemberID` FROM `ClubRoles` r
        INNER JOIN `GroupCoaches` gc ON gc.`ClubRoleID` = r.`ClubRoleID`
        INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` AND g.`ClubID` = r.`ClubID`
        INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1
        INNER JOIN `MemberGroups` mg ON mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL
        WHERE r.`Active` = 1 AND r.`Role` = 'coach';
    DROP TEMPORARY TABLE IF EXISTS `tmpMedCoachCounts`;
    CREATE TEMPORARY TABLE `tmpMedCoachCounts` (`ClubID` INT UNSIGNED NOT NULL, `UserID` INT UNSIGNED NOT NULL, `Expiring` INT NOT NULL,
        `Expired` INT NOT NULL, `Missing` INT NOT NULL, `Unconfirmed` INT NOT NULL, PRIMARY KEY (`ClubID`, `UserID`)) ENGINE=MEMORY;
    INSERT INTO `tmpMedCoachCounts` (`ClubID`, `UserID`, `Expiring`, `Expired`, `Missing`, `Unconfirmed`)
        SELECT x.`ClubID`, x.`UserID`, SUM(t.`Status` = 'expiring'), SUM(t.`Status` = 'expired'), SUM(t.`Status` = 'missing'), SUM(t.`Unconfirmed` = 1)
        FROM `tmpMedCoachMembers` x INNER JOIN `tmpMedStatus` t ON t.`MemberID` = x.`MemberID` GROUP BY x.`ClubID`, x.`UserID`;
    UPDATE `tmpMedDigest` d INNER JOIN `tmpMedCoachCounts` k ON k.`ClubID` = d.`ClubID` AND k.`UserID` = d.`UserID`
        SET d.`Expiring` = k.`Expiring`, d.`Expired` = k.`Expired`, d.`Missing` = k.`Missing`, d.`Unconfirmed` = k.`Unconfirmed`
        WHERE d.`AsCoach` = 1;
    DELETE FROM `tmpMedDigest` WHERE `Expiring` + `Expired` + `Missing` + `Unconfirmed` = 0 OR (IFNULL(_ClubID, 0) <> 0 AND `ClubID` <> _ClubID);
    DELETE d FROM `tmpMedDigest` d LEFT JOIN `Users` u ON u.`UserID` = d.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE u.`UserID` IS NULL;
    DELETE d FROM `tmpMedDigest` d INNER JOIN `MedicalReminders` r ON r.`Kind` = 'digest' AND r.`ClubID` = d.`ClubID` AND r.`MemberID` = 0
        AND r.`UserID` = d.`UserID` AND r.`ForDate` = mymonday;
    START TRANSACTION;
    INSERT INTO `MedicalReminders` (`ClubID`, `MemberID`, `UserID`, `Kind`, `ForDate`)
        SELECT s.`ClubID`, s.`MemberID`, s.`UserID`, s.`Kind`, s.`ForDate` FROM `tmpMedSend` s;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT s.`UserID`, NULL, 'medical_reminder', s.`MemberID`, LEFT(IF(u.`LangID` = 1,
            CONCAT('Medical certificate – ', TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), ' (', c.`ShortName`, '): ',
                   IF(s.`Missing` = 1, 'needed by ', 'valid until '), DATE_FORMAT(s.`ForDate`, '%e %b %Y'),
                   IF(s.`Kind` = 'd0', ' – time for the exam.', '.')),
            CONCAT('Liječnička svjedodžba – ', TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), ' (', c.`ShortName`, '): ',
                   IF(s.`Missing` = 1, 'potrebna do ', 'vrijedi do '), DATE_FORMAT(s.`ForDate`, '%d.%m.%Y.'),
                   IF(s.`Kind` = 'd0', ' Vrijeme je za pregled.', ''))), 255)
        FROM `tmpMedSend` s INNER JOIN `Users` u ON u.`UserID` = s.`UserID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`;
    INSERT INTO `MedicalReminders` (`ClubID`, `MemberID`, `UserID`, `Kind`, `ForDate`)
        SELECT d.`ClubID`, 0, d.`UserID`, 'digest', mymonday FROM `tmpMedDigest` d;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT d.`UserID`, NULL, 'medical_digest', d.`ClubID`, LEFT(IF(u.`LangID` = 1,
            CONCAT('Medical certificates – ', c.`ShortName`, IF(d.`AsCoach` = 1, ' (your groups)', ''), ': ',
                   CONCAT_WS(', ', IF(d.`Expiring` > 0, CONCAT('running out ', d.`Expiring`), NULL), IF(d.`Expired` > 0, CONCAT('expired ', d.`Expired`), NULL),
                             IF(d.`Missing` > 0, CONCAT('missing ', d.`Missing`), NULL), IF(d.`Unconfirmed` > 0, CONCAT('entered by a parent ', d.`Unconfirmed`), NULL)), '.'),
            CONCAT('Liječničke svjedodžbe – ', c.`ShortName`, IF(d.`AsCoach` = 1, ' (vaše grupe)', ''), ': ',
                   CONCAT_WS(', ', IF(d.`Expiring` > 0, CONCAT('uskoro istječe ', d.`Expiring`), NULL), IF(d.`Expired` > 0, CONCAT('istekla ', d.`Expired`), NULL),
                             IF(d.`Missing` > 0, CONCAT('nema je ', d.`Missing`), NULL), IF(d.`Unconfirmed` > 0, CONCAT('unio roditelj ', d.`Unconfirmed`), NULL)), '.')), 255)
        FROM `tmpMedDigest` d INNER JOIN `Users` u ON u.`UserID` = d.`UserID` INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`;
    COMMIT;
    SELECT COUNT(*) INTO myrem FROM `tmpMedSend`;
    SELECT COUNT(*) INTO mydig FROM `tmpMedDigest`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` IN ('medical_reminder', 'medical_digest') AND n.`FromUserID` IS NULL;
    SELECT 'mails' AS _set, u.`UserID`, u.`Email`, u.`LangID`, s.`Kind`, s.`MemberID`, c.`ShortName` AS `ClubName`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `MemberName`,
        DATE_FORMAT(s.`ForDate`, '%Y-%m-%d') AS `ForDate`, s.`Missing`, 0 AS `Expiring`, 0 AS `Expired`, 0 AS `MissingCount`, 0 AS `Unconfirmed`, 0 AS `AsCoach`
        FROM `tmpMedSend` s INNER JOIN `Users` u ON u.`UserID` = s.`UserID` INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`
        WHERE IFNULL(u.`Email`, '') <> ''
    UNION ALL
    SELECT 'mails', u.`UserID`, u.`Email`, u.`LangID`, 'digest', 0, c.`ShortName`, '', DATE_FORMAT(mymonday, '%Y-%m-%d'), 0,
        d.`Expiring`, d.`Expired`, d.`Missing`, d.`Unconfirmed`, d.`AsCoach`
        FROM `tmpMedDigest` d INNER JOIN `Users` u ON u.`UserID` = d.`UserID` INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`
        WHERE IFNULL(u.`Email`, '') <> '';
    SELECT 'summary' AS _set, myrem AS `Reminders`, mydig AS `Digests`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
