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
    -- Codes: 117642 no such payment of a club of yours | 117002 | 117003 | 117004 | 117639 already undone
    --        | 117612 no reason | 117010.
    -- Sets: payment { PaymentID, ClubID, MemberID, Method, AmountCents, TransactionID, ConfirmationNo, ConfirmationYear, Status }, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myline, mycharge INT UNSIGNED DEFAULT 0;
    DECLARE mypaystatus VARCHAR(8) DEFAULT '';
    DECLARE myapplied INT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT DISTINCT a.`ChargeID` FROM `PaymentAllocations` a WHERE a.`PaymentID` = _PaymentID AND a.`Status` = 'undone' AND a.`UndoneAt` IS NOT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubPaymentUndo: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT p.`ClubID`, IFNULL(p.`MemberID`, 0), IFNULL(p.`TransactionID`, 0), p.`Status` INTO myclub, mymember, myline, mypaystatus
        FROM `Payments` p WHERE p.`PaymentID` = _PaymentID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    SET mydone = 0;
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
    SET mydone = 0;
    START TRANSACTION;
    UPDATE `PaymentAllocations` SET `Status` = 'undone', `UndoneAt` = NOW() WHERE `PaymentID` = _PaymentID AND `Status` = 'active';
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mycharge;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `ChargePaidRecalc`(mycharge);
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    UPDATE `Payments` SET `Status` = 'undone', `UndoneAt` = NOW(), `UndoneByUserID` = _UserID, `UndoneByName` = IFNULL(mybyname, ''), `UndoReason` = myreason
        WHERE `PaymentID` = _PaymentID;
    IF myline > 0 THEN
        UPDATE `BankTransactions` SET `Status` = 'unmatched', `PaymentID` = NULL, `MatchKind` = '', `SuggestMemberID` = NULL, `SuggestChargeID` = NULL,
               `Suggestion` = NULL, `AutoOff` = 1, `Note` = myreason, `DecidedByUserID` = _UserID, `DecidedByName` = IFNULL(mybyname, ''), `DecidedAt` = NOW()
            WHERE `TransactionID` = myline;
    END IF;
    IF mymember > 0 THEN
        CALL `MemberCreditApply`(mymember, _UserID, mybyname, myapplied);
    END IF;
    CALL `TreasuryPaymentHook`(_PaymentID, 'undone');
    COMMIT;
    SELECT 'payment' AS _set, p.`PaymentID`, p.`ClubID`, p.`MemberID`, p.`Method`, p.`AmountCents`, p.`TransactionID`, p.`ConfirmationNo`, p.`ConfirmationYear`,
        p.`Status`, p.`PaidOn`
        FROM `Payments` p WHERE p.`PaymentID` = _PaymentID;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    IF mymember > 0 THEN
        CALL `MemberFeeWatchersFill`(mymember);
    END IF;
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
