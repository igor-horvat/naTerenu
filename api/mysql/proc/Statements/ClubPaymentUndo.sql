USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPaymentUndo`;
DELIMITER $$
CREATE PROCEDURE `ClubPaymentUndo`(
    IN _UserID    INT UNSIGNED,
    IN _PaymentID INT UNSIGNED,
    IN _Reason    VARCHAR(300)
)
MyProc:BEGIN
    -- UNDO A PAYMENT -- A BANK LINE'S MATCH OR A CASH PAYMENT (PLAN §4.5 step 3: "undoing a match reverses
    -- all three, audited", §5.12; task 14): THE TREASURER OR THE PRESIDENT, WITH A REASON (at least 3
    -- characters). ONE TRANSACTION: every allocation the payment made (also those the credit rule made
    -- later) is undone, each charge it paid gets its paid amount and status back (ChargePaidRecalc), the
    -- payment is `undone` (the row stays: a cash confirmation keeps its number, struck out), the bank
    -- line goes back to `unmatched` with AutoOff (never paid automatically again: only suggested), the
    -- member's other credit is applied again (MemberCreditApply), and the treasury's hook is told
    -- (TreasuryPaymentHook 'undone': task 22's storno). Audited by the controller (statements.payment-undo).
    -- TASK 77: A PAYMENT OF A GROUP (one family line, one family cash payment: Payments.GroupID) UNDOES THE WHOLE GROUP -- every
    -- member's payment the same way, the group `undone` (its confirmation number stays, struck out), its treasury entries storno'd
    -- (they carry the group's first payment: TreasuryGroupHook), the line back to unmatched.
    -- Codes: 117642 no such payment of a club of yours | 117002 | 117003 | 117004 | 117639 already undone
    --        | 117612 no reason | 117010.
    -- Sets: payment { PaymentID, ClubID, MemberID, Method, AmountCents, TransactionID, ConfirmationNo, ConfirmationYear, Status, GroupID },
    --       watchers (every member of the group).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myline, mycharge, mygroup, mypid INT UNSIGNED DEFAULT 0;
    DECLARE mypaystatus VARCHAR(8) DEFAULT '';
    DECLARE myapplied INT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubPaymentUndo: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT p.`ClubID`, IFNULL(p.`MemberID`, 0), IFNULL(p.`TransactionID`, 0), p.`Status`, IFNULL(p.`GroupID`, 0) INTO myclub, mymember, myline, mypaystatus, mygroup
        FROM `Payments` p WHERE p.`PaymentID` = _PaymentID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypaystatus <> 'active' THEN
        SELECT 117639 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 117612 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    -- what is undone: the payment, or every active payment of its group
    DROP TEMPORARY TABLE IF EXISTS `tmpUndoPayments`;
    CREATE TEMPORARY TABLE `tmpUndoPayments` (`PaymentID` INT UNSIGNED NOT NULL PRIMARY KEY, `MemberID` INT UNSIGNED NOT NULL) ENGINE=MEMORY;
    IF mygroup > 0 THEN
        INSERT INTO `tmpUndoPayments` (`PaymentID`, `MemberID`)
            SELECT p.`PaymentID`, IFNULL(p.`MemberID`, 0) FROM `Payments` p WHERE p.`GroupID` = mygroup AND p.`Status` = 'active';
    ELSE
        INSERT INTO `tmpUndoPayments` (`PaymentID`, `MemberID`) VALUES (_PaymentID, mymember);
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpUndoCharges`;
    CREATE TEMPORARY TABLE `tmpUndoCharges` (`ChargeID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    START TRANSACTION;
    SET mypid = IFNULL((SELECT MIN(u.`PaymentID`) FROM `tmpUndoPayments` u), 0);
    WHILE mypid > 0 DO
        SET mymember = IFNULL((SELECT u.`MemberID` FROM `tmpUndoPayments` u WHERE u.`PaymentID` = mypid), 0);
        DELETE FROM `tmpUndoCharges`;
        INSERT IGNORE INTO `tmpUndoCharges` (`ChargeID`)
            SELECT a.`ChargeID` FROM `PaymentAllocations` a WHERE a.`PaymentID` = mypid AND a.`Status` = 'active';
        UPDATE `PaymentAllocations` SET `Status` = 'undone', `UndoneAt` = NOW() WHERE `PaymentID` = mypid AND `Status` = 'active';
        SET mycharge = IFNULL((SELECT MIN(c.`ChargeID`) FROM `tmpUndoCharges` c), 0);
        WHILE mycharge > 0 DO
            CALL `ChargePaidRecalc`(mycharge);
            SET mycharge = IFNULL((SELECT MIN(c.`ChargeID`) FROM `tmpUndoCharges` c WHERE c.`ChargeID` > mycharge), 0);
        END WHILE;
        UPDATE `Payments` SET `Status` = 'undone', `UndoneAt` = NOW(), `UndoneByUserID` = _UserID, `UndoneByName` = IFNULL(mybyname, ''), `UndoReason` = myreason
            WHERE `PaymentID` = mypid;
        IF mymember > 0 THEN
            CALL `MemberCreditApply`(mymember, _UserID, mybyname, myapplied);
        END IF;
        CALL `TreasuryPaymentHook`(mypid, 'undone');
        SET mypid = IFNULL((SELECT MIN(u.`PaymentID`) FROM `tmpUndoPayments` u WHERE u.`PaymentID` > mypid), 0);
    END WHILE;
    IF mygroup > 0 THEN
        UPDATE `PaymentGroups` SET `Status` = 'undone', `UndoneAt` = NOW(), `UndoneByUserID` = _UserID, `UndoneByName` = IFNULL(mybyname, ''), `UndoReason` = myreason
            WHERE `GroupID` = mygroup;
    END IF;
    IF myline > 0 THEN
        UPDATE `BankTransactions` SET `Status` = 'unmatched', `PaymentID` = NULL, `PaymentGroupID` = NULL, `MatchKind` = '', `SuggestMemberID` = NULL,
               `SuggestChargeID` = NULL, `Suggestion` = NULL, `AutoOff` = 1, `Note` = myreason, `DecidedByUserID` = _UserID, `DecidedByName` = IFNULL(mybyname, ''),
               `DecidedAt` = NOW()
            WHERE `TransactionID` = myline;
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpUndoCharges`;
    SELECT 'payment' AS _set, p.`PaymentID`, p.`ClubID`, p.`MemberID`, p.`Method`, p.`AmountCents`, p.`TransactionID`, p.`ConfirmationNo`, p.`ConfirmationYear`,
        p.`Status`, p.`PaidOn`, p.`GroupID`
        FROM `Payments` p WHERE p.`PaymentID` = _PaymentID;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    SET mymember = IFNULL((SELECT MIN(u.`MemberID`) FROM `tmpUndoPayments` u WHERE u.`MemberID` > 0), 0);
    WHILE mymember > 0 DO
        CALL `MemberFeeWatchersFill`(mymember);
        SET mymember = IFNULL((SELECT MIN(u.`MemberID`) FROM `tmpUndoPayments` u WHERE u.`MemberID` > mymember), 0);
    END WHILE;
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpUndoPayments`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
