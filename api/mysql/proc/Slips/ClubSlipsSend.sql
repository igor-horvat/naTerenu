USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSlipsSend`;
DELIMITER $$
CREATE PROCEDURE `ClubSlipsSend`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- "POŠALJITE NEPOSLANE UPLATNICE" (task 13; PLAN §4.4 "the treasurer issues and sends"): THE
    -- TREASURER OR THE PRESIDENT. Every charge of the club that is open and payable gets the slips
    -- it lacks (SlipsMakeForCharge: a payer with a live slip gets none more) and a FAILED mail is
    -- queued again. What it is for: the charges issued while the club was in SETUP (nothing was sent
    -- then; PLAN §3.1 step 11 "from then on slips ... are sent"), a payer who claimed the member after
    -- the issue, a mail that failed. Only from a club that may send to parents (117009 in setup) and
    -- has a default account (117624). One transaction; the worker mails. Audited by the controller as
    -- fees.slips-send.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117009 | 117624 | 117010.
    -- Sets: sent { ClubID, Made, Requeued }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycharge, mymade, mytotal, myrequeued INT UNSIGNED DEFAULT 0;
    DECLARE mywhy VARCHAR(12) DEFAULT '';
    DECLARE mycur CURSOR FOR
        SELECT v.`ChargeID` FROM `SlipCharges` v WHERE v.`ClubID` = _ClubID AND v.`SlipState` = 'open' ORDER BY v.`ChargeID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubSlipsSend: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSlipAccountCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `Slips` s INNER JOIN `SlipCharges` v ON v.`ChargeID` = s.`ChargeID`
        SET s.`MailState` = 'queued', s.`ClaimedAt` = NULL
        WHERE s.`ClubID` = _ClubID AND s.`MailState` = 'failed' AND s.`ReplacedAt` IS NULL AND s.`PayerUserID` IS NOT NULL AND v.`SlipState` = 'open';
    SET myrequeued = ROW_COUNT();
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mycharge;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `SlipsMakeForCharge`(mycharge, 0, mymade, mywhy);
        SET mytotal = mytotal + mymade;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    COMMIT;
    SELECT 'sent' AS _set, _ClubID AS `ClubID`, mytotal AS `Made`, myrequeued AS `Requeued`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
