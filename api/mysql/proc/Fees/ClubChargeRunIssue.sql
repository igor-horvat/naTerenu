USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeRunIssue`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeRunIssue`(
    IN _UserID INT UNSIGNED,
    IN _RunID  INT UNSIGNED
)
MyProc:BEGIN
    -- ISSUE A DRAFT (PLAN §4.3 step 3: "ONLY ISSUED CHARGES ARE OWED"; task 12): THE TREASURER OR
    -- THE PRESIDENT. One transaction; the work is ChargeRunIssueDo's (who is charged, the
    -- references, never twice for a member, a plan and a period, never a member who left). Works
    -- in a club in `setup` too: the charges exist, NOTHING IS SENT. In an ACTIVE club with a
    -- default account the slips are queued in the same transaction (task 13: ChargeRunIssueDo ->
    -- SlipsMakeForRun) and the worker mails them. Audited by the controller as fees.run-issue.
    -- Codes: 117606 no such run of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117607 already issued | 117620 nothing to issue.
    -- Sets: run { RunID, ClubID, Period, Issued, TotalCents, Slips (queued now), SlipsHeld: '' | setup | noAccount }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus, myrunstatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myissued INT UNSIGNED DEFAULT 0;
    DECLARE mytotal BIGINT UNSIGNED DEFAULT 0;
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myslips INT UNSIGNED DEFAULT 0;
    DECLARE myheld VARCHAR(12) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeRunIssue: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, r.`Status`, r.`Period` INTO myclub, myrunstatus, myperiod FROM `ChargeRuns` r WHERE r.`RunID` = _RunID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117606 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117606 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myrunstatus <> 'draft' THEN
        SELECT 117607 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ChargeRunLines` l INNER JOIN `ClubMembers` m ON m.`MemberID` = l.`MemberID`
                   WHERE l.`RunID` = _RunID AND l.`Skip` = 0 AND l.`Exempt` = 0 AND l.`AmountCents` > 0 AND m.`LeftDate` IS NULL) THEN
        SELECT 117620 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `ChargeRunIssueDo`(_RunID, _UserID, mybyname, 0, myissued, mytotal);
    COMMIT;
    SET myslips = (SELECT COUNT(*) FROM `Slips` s INNER JOIN `Charges` ch ON ch.`ChargeID` = s.`ChargeID` WHERE ch.`RunID` = _RunID AND s.`ReplacedAt` IS NULL);
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SET myheld = 'setup';
    ELSE
        CALL `ClubSlipAccountCheck`(myclub, mycode);
        SET myheld = IF(mycode <> 0, 'noAccount', '');
    END IF;
    SELECT 'run' AS _set, _RunID AS `RunID`, myclub AS `ClubID`, myperiod AS `Period`, myissued AS `Issued`, mytotal AS `TotalCents`,
        myslips AS `Slips`, myheld AS `SlipsHeld`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
