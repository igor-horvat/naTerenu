USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDunningGet`;
DELIMITER $$
CREATE PROCEDURE `ClubDunningGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Day    DATE               -- the day to preview: today (Zagreb's); another day only in the code profile (the controller)
)
MyProc:BEGIN
    -- "DUŽNICI I OPOMENE": THE STEPS, THE STOP AND WHAT WOULD GO OUT ON _Day (PLAN §4.6 steps 1, 2 and 6; task 15).
    -- THE TREASURER OR THE PRESIDENT (117002 for another role). The preview is DunningCandidatesFill -- the very
    -- rule the daily step sends by -- so "what would go out today" is what goes out.
    -- Codes: 117001 | 117002.
    -- Sets: club { ClubID, Status, ShortName }, steps [{ StepKey, Ord, Enabled, Days, Push, Email, WithSlip, WithCard,
    --       TextHr, TextEn, Custom }], state { Day, Stop, LastImportAt, ImportAgeDays, Accounts, MaxAgeDays, UpdatedByName,
    --       UpdatedAt }, counts { Due, Sent, Paused, PaidToday, NoPayer, Stopped, Messages (payer x member that would get
    --       one), Payers }, preview [{ ChargeID, MemberID, MemberNo, Name, Surname, PlanName, Period, Kind, DueDate,
    --       OpenCents, Days, StepKey, Round, Push, Email, Status, PauseUntil, Payers: 'Ana Horvat, Ivan Horvat' }],
    --       pauses [{ PauseID, MemberID, MemberNo, Name, Surname, FromDate, Until, Reason, ByName, CreatedAt }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myday DATE DEFAULT IFNULL(_Day, CURDATE());
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `DunningCandidatesFill`(_ClubID, myday);
    -- (a temporary table cannot be opened twice in one statement: the members with something due, apart)
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningDue`;
    CREATE TEMPORARY TABLE `tmpDunningDue` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpDunningDue` (`MemberID`) SELECT t.`MemberID` FROM `tmpDunning` t WHERE t.`Status` = 'due';
    SELECT 'club' AS _set, c.`ClubID`, c.`Status`, c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'steps' AS _set, s.`StepKey`, s.`Ord`, s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard`, s.`TextHr`, s.`TextEn`, s.`Custom`
        FROM `tmpDunningSteps` s ORDER BY s.`Ord`;
    SELECT 'state' AS _set, myday AS `Day`, k.`Stop`, k.`LastImportAt`, k.`ImportAgeDays`, k.`Accounts`, 10 AS `MaxAgeDays`,
        (SELECT d.`UpdatedByName` FROM `DunningSteps` d WHERE d.`ClubID` = _ClubID ORDER BY d.`DateLC` DESC LIMIT 1) AS `UpdatedByName`,
        (SELECT MAX(d.`DateLC`) FROM `DunningSteps` d WHERE d.`ClubID` = _ClubID) AS `UpdatedAt`
        FROM `tmpDunningClub` k;
    SELECT 'counts' AS _set, CAST(IFNULL(SUM(t.`Status` = 'due'), 0) AS UNSIGNED) AS `Due`, CAST(IFNULL(SUM(t.`Status` = 'sent'), 0) AS UNSIGNED) AS `Sent`,
        CAST(IFNULL(SUM(t.`Status` = 'paused'), 0) AS UNSIGNED) AS `Paused`, CAST(IFNULL(SUM(t.`Status` = 'paidToday'), 0) AS UNSIGNED) AS `PaidToday`,
        CAST(IFNULL(SUM(t.`Status` = 'noPayer'), 0) AS UNSIGNED) AS `NoPayer`, CAST(IFNULL(SUM(t.`Status` = 'stopped'), 0) AS UNSIGNED) AS `Stopped`,
        (SELECT COUNT(DISTINCT p.`MemberID`, p.`UserID`) FROM `tmpDunningPayers` p
            WHERE p.`MemberID` IN (SELECT d.`MemberID` FROM `tmpDunningDue` d)) AS `Messages`
        FROM `tmpDunning` t;
    SELECT 'preview' AS _set, t.`ChargeID`, t.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, ch.`PlanName`, ch.`Period`, ch.`Kind`, t.`DueDate`,
        t.`OpenCents`, t.`Days`, t.`StepKey`, t.`Round`, t.`Push`, t.`Email`, t.`Status`, t.`PauseUntil`,
        (SELECT GROUP_CONCAT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) ORDER BY u.`Name` SEPARATOR ', ')
            FROM `tmpDunningPayers` p INNER JOIN `Users` u ON u.`UserID` = p.`UserID` WHERE p.`MemberID` = t.`MemberID`) AS `Payers`
        FROM `tmpDunning` t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        INNER JOIN `Charges` ch ON ch.`ChargeID` = t.`ChargeID`
        ORDER BY FIELD(t.`Status`, 'due', 'noPayer', 'paused', 'paidToday', 'stopped', 'sent'), m.`Surname`, m.`Name`, t.`DueDate`
        LIMIT 2000;
    SELECT 'pauses' AS _set, p.`PauseID`, p.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, p.`FromDate`, p.`Until`, p.`Reason`, p.`ByName`, p.`CreatedAt`
        FROM `DunningPauses` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        WHERE p.`ClubID` = _ClubID AND p.`EndedAt` IS NULL AND p.`Until` >= myday
        ORDER BY p.`Until`, m.`Surname`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunning`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningDue`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClub`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningPayers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningSteps`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
