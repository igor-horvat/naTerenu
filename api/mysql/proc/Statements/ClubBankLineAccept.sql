USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBankLineAccept`;
DELIMITER $$
CREATE PROCEDURE `ClubBankLineAccept`(
    IN _UserID        INT UNSIGNED,
    IN _TransactionID INT UNSIGNED
)
MyProc:BEGIN
    -- ACCEPT A SUGGESTION, ONE CLICK (PLAN §4.5 step 2; task 14): THE TREASURER OR THE PRESIDENT. The
    -- suggested member is paid by the default rule WORKED OUT NOW (BankAllocationDefault: the named
    -- charge first, then the oldest open charges, the rest a credit -- so a charge paid meanwhile is not
    -- paid twice), through BankLinePay: the payment, its allocations, the charges, the credit rule, and
    -- the payer remembered (PayerHints). Audited by the controller (statements.line-accept).
    -- Codes: 117635 no such line of a club of yours | 117002 | 117003 | 117004 | 117636 not suggested
    --        | 117637 | 117641 | 117010.
    -- Sets: line, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, mypayment, mystatement INT UNSIGNED DEFAULT 0;
    DECLARE mylinestatus, myafter VARCHAR(12) DEFAULT '';
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mynamed INT UNSIGNED DEFAULT 0;
    DECLARE myamount, myrest BIGINT DEFAULT 0;
    DECLARE mykind VARCHAR(8) DEFAULT '';
    DECLARE myjson JSON DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBankLineAccept: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT t.`ClubID`, t.`Status`, t.`Direction`, t.`StatementID` INTO myclub, mylinestatus, mydir, mystatement
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117635 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117635 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    IF mydir <> 'in' OR mylinestatus <> 'suggested' THEN
        SELECT 117636 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(t.`SuggestMemberID`, 0), IFNULL(t.`SuggestChargeID`, 0), t.`AmountCents`, t.`MatchKind` INTO mymember, mynamed, myamount, mykind
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID;
    IF mykind = 'family' THEN
        -- task 77: a family slip's line: split again NOW over its charges, the rest to the default member's credit
        CALL `ClubBankLineFamilyAccept`(_UserID, _TransactionID, 0);
        LEAVE MyProc;
    END IF;
    IF mymember = 0 THEN
        SELECT 117636 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `BankAllocationDefault`(mymember, mynamed, myamount, myjson, myrest);
    CALL `BankLinePay`(_TransactionID, mymember, myjson, IF(mykind = '', 'manual', mykind), _UserID, mybyname, 0, mypayment, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'line' AS _set, t.`TransactionID`, t.`StatementID`, t.`ClubID`, t.`Status`, t.`MatchKind`, t.`PaymentID`, t.`SuggestMemberID`, t.`AmountCents`,
        t.`NotFeeType`, t.`Note`, p.`MemberID` AS `PaidMemberID`
        FROM `BankTransactions` t LEFT JOIN `Payments` p ON p.`PaymentID` = t.`PaymentID`
        WHERE t.`TransactionID` = _TransactionID;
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
