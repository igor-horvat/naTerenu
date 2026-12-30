USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCreditRefundCancel`;
DELIMITER $$
CREATE PROCEDURE `ClubCreditRefundCancel`(
    IN _UserID   INT UNSIGNED,
    IN _RefundID INT UNSIGNED,
    IN _Reason   VARCHAR(300)
)
MyProc:BEGIN
    -- CANCEL A CREDIT PAID BACK (task 77): the treasurer or the president, with a reason -- a prepared bank refund that will not be
    -- sent, or a cash one entered by mistake (its isplatnica is storno'd: both rows stay). The refund's charge is cancelled, the
    -- credit is the member's again (and pays the oldest open charges first: MemberCreditApply). A bank refund the statement has
    -- already paid is not cancelled here (the money left: 118176). Audited by the controller (fees.credit-refund-cancel).
    -- POST /fees/refunds/:id/cancel. Codes: 118176 no such refund of a club of yours, or not cancellable | 117002 | 117003 | 117004
    --        | 117612 the reason | 117010. Sets: refund, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, mycharge, myentry, mystorno, myreleased, myapplied INT UNSIGNED DEFAULT 0;
    DECLARE mymethod VARCHAR(6) DEFAULT '';
    DECLARE myrstatus VARCHAR(10) DEFAULT '';
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCreditRefundCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, r.`MemberID`, r.`ChargeID`, r.`Method`, r.`Status`, IFNULL(r.`TreasuryEntryID`, 0)
        INTO myclub, mymember, mycharge, mymethod, myrstatus, myentry
        FROM `CreditRefunds` r WHERE r.`RefundID` = _RefundID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118176 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 118176 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 117612 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT (myrstatus = 'prepared' OR (myrstatus = 'paid' AND mymethod = 'cash')) THEN
        SELECT 118176 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF myentry > 0 THEN
        CALL `TreasuryEntryStornoDo`(myentry, _UserID, mybyname, myreason, mystorno);
    END IF;
    CALL `ChargeReleaseToCredit`(mycharge, myreleased);
    UPDATE `Charges` SET `Status` = 'cancelled', `Reason` = myreason, `StatusByUserID` = _UserID, `StatusByName` = IFNULL(mybyname, ''), `StatusAt` = NOW()
        WHERE `ChargeID` = mycharge;
    UPDATE `CreditRefunds` SET `Status` = 'cancelled', `CancelledByUserID` = _UserID, `CancelledByName` = IFNULL(mybyname, ''), `CancelledAt` = NOW(),
           `CancelReason` = myreason
        WHERE `RefundID` = _RefundID;
    CALL `MemberCreditApply`(mymember, _UserID, mybyname, myapplied);
    COMMIT;
    CALL `CreditRefundSets`(_RefundID);
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    CALL `MemberFeeWatchersFill`(mymember);
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
