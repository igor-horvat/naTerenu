USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDunningSentList`;
DELIMITER $$
CREATE PROCEDURE `ClubDunningSentList`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _From     DATE,            -- NULL = 60 days back
    IN _To       DATE,            -- NULL = today
    IN _MemberID INT UNSIGNED     -- 0 = every member
)
MyProc:BEGIN
    -- "POSLANO" -- WHAT WENT OUT (PLAN §4.6 step 6; task 15): THE TREASURER OR THE PRESIDENT. One row per MESSAGE
    -- (a payer, a member, a day): the highest step in it, how many charges and how much, by which channels, and what
    -- became of it (DunningSent.State of its rows: sent | alerted | noEmail | failed | dropped (+ why) | queued |
    -- sending). The payer is named (an erased account: empty). Newest first, at most 1000.
    -- Codes: 117001 | 117002.
    -- Sets: messages [{ RunDay, MemberID, MemberNo, Name, Surname, PayerUserID, PayerName, Via, StepKey, Charges,
    --       OpenCents, Push, Email, WithSlip, WithCard, States, DropReasons, SentAt }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myto DATE DEFAULT IFNULL(_To, CURDATE() + INTERVAL 400 DAY);
    DECLARE myfrom DATE DEFAULT IFNULL(_From, CURDATE() - INTERVAL 60 DAY);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'messages' AS _set, s.`RunDay`, s.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, s.`PayerUserID`,
        IFNULL((SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = s.`PayerUserID` AND u.`DeletedAt` IS NULL), '') AS `PayerName`,
        MIN(s.`Via`) AS `Via`,
        ELT(MAX(FIELD(s.`StepKey`, 'before', 'after', 'warning', 'monthly')), 'before', 'after', 'warning', 'monthly') AS `StepKey`,
        COUNT(*) AS `Charges`, CAST(SUM(s.`OpenCents`) AS UNSIGNED) AS `OpenCents`,
        MAX(s.`Push`) AS `Push`, MAX(s.`Email`) AS `Email`, MAX(s.`WithSlip`) AS `WithSlip`, MAX(s.`WithCard`) AS `WithCard`,
        GROUP_CONCAT(DISTINCT s.`State` ORDER BY s.`State` SEPARATOR ',') AS `States`,
        GROUP_CONCAT(DISTINCT NULLIF(s.`DropReason`, '') ORDER BY s.`DropReason` SEPARATOR ',') AS `DropReasons`,
        MAX(s.`SentAt`) AS `SentAt`
        FROM `DunningSent` s
        INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        WHERE s.`ClubID` = _ClubID AND s.`RunDay` BETWEEN myfrom AND myto
          AND (IFNULL(_MemberID, 0) = 0 OR s.`MemberID` = _MemberID)
        GROUP BY s.`RunDay`, s.`MemberID`, s.`PayerUserID`
        ORDER BY s.`RunDay` DESC, m.`Surname`, m.`Name`, s.`PayerUserID`
        LIMIT 1000;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
