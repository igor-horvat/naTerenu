USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeCancelToCredit`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeCancelToCredit`(
    IN _UserID   INT UNSIGNED,
    IN _ChargeID INT UNSIGNED,
    IN _Reason   VARCHAR(300)
)
MyProc:BEGIN
    -- CANCEL A CHARGE THAT WAS (PARTLY) PAID, THE MONEY BECOMING THE MEMBER'S CREDIT (task 77, PLAN §4.22 step 4: "credits:
    -- overpaid OR WRITTEN BACK"): the treasurer or the president, with a reason. ClubChargeStatusSet's cancel still refuses a
    -- paid charge (117621: the payment is real, only where it goes changes) -- this is the other way. What was paid of it is
    -- released (ChargeReleaseToCredit), the charge cancelled, the credit used at once on the member's oldest open charges
    -- (MemberCreditApply) -- what is left stays a credit, to be used or paid back (ClubCreditRefund). A CHARGE SPLIT INTO
    -- INSTALMENTS is cancelled through its parts: every part still live is cancelled the same way (one paid part's money becomes
    -- the credit). Audited by the controller (fees.charge-cancel-credit). POST /fees/charges/:id/cancel-to-credit.
    -- Codes: 117609 | 117002 | 117003 | 117004 | 117612 the reason | 117613 not in a state for that | 117010.
    -- Sets: charge { ChargeID, ClubID, MemberID, Status, Cancelled, ReleasedCents, CreditCents }, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, mytarget, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(16) DEFAULT '';
    DECLARE mychstatus VARCHAR(12) DEFAULT '';
    DECLARE myinst, myinstno TINYINT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myreleased, myone, myapplied, mycount INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeCancelToCredit: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT ch.`ClubID`, ch.`MemberID`, ch.`Kind`, ch.`Status`, ch.`Instalments`, ch.`InstalmentNo`
        INTO myclub, mymember, mykind, mychstatus, myinst, myinstno
        FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117609 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117609 AS exit_code; LEAVE MyProc;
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
    DROP TEMPORARY TABLE IF EXISTS `tmpCancelTargets`;
    CREATE TEMPORARY TABLE `tmpCancelTargets` (`ChargeID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    IF mykind IN ('fee', 'opening') AND mychstatus = 'cancelled' AND myinst > 0 AND myinstno = 0 THEN
        INSERT INTO `tmpCancelTargets` (`ChargeID`)
            SELECT ch.`ChargeID` FROM `Charges` ch WHERE ch.`InstalmentOfChargeID` = _ChargeID AND ch.`Status` IN ('open', 'partly', 'paid');
    ELSEIF mykind IN ('fee', 'opening') AND mychstatus IN ('open', 'partly', 'paid') THEN
        INSERT INTO `tmpCancelTargets` (`ChargeID`) VALUES (_ChargeID);
    END IF;
    SET mycount = IFNULL((SELECT COUNT(*) FROM `tmpCancelTargets`), 0);
    IF mycount = 0 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpCancelTargets`;
        SELECT 117613 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = mymember FOR UPDATE;
    SET mytarget = IFNULL((SELECT MIN(t.`ChargeID`) FROM `tmpCancelTargets` t), 0);
    WHILE mytarget > 0 DO
        CALL `ChargeReleaseToCredit`(mytarget, myone);
        SET myreleased = myreleased + IFNULL(myone, 0);
        UPDATE `Charges` SET `Status` = 'cancelled', `Reason` = myreason, `StatusByUserID` = _UserID, `StatusByName` = IFNULL(mybyname, ''), `StatusAt` = NOW()
            WHERE `ChargeID` = mytarget;
        UPDATE `Slips` SET `MailState` = 'dropped' WHERE `ChargeID` = mytarget AND `MailState` = 'queued';
        SET mytarget = IFNULL((SELECT MIN(t.`ChargeID`) FROM `tmpCancelTargets` t WHERE t.`ChargeID` > mytarget), 0);
    END WHILE;
    CALL `MemberCreditApply`(mymember, _UserID, mybyname, myapplied);
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpCancelTargets`;
    SELECT 'charge' AS _set, _ChargeID AS `ChargeID`, myclub AS `ClubID`, mymember AS `MemberID`, 'cancelled' AS `Status`, mycount AS `Cancelled`,
        myreleased AS `ReleasedCents`, CAST(IFNULL((SELECT c.`CreditCents` FROM `MemberCredits` c WHERE c.`MemberID` = mymember), 0) AS SIGNED) AS `CreditCents`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    CALL `MemberFeeWatchersFill`(mymember);
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
