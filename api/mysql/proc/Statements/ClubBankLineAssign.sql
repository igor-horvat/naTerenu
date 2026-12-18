USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBankLineAssign`;
DELIMITER $$
CREATE PROCEDURE `ClubBankLineAssign`(
    IN _UserID        INT UNSIGNED,
    IN _TransactionID INT UNSIGNED,
    IN _MemberID      INT UNSIGNED,
    IN _Allocations   JSON             -- [{ "ChargeID": n, "AmountCents": n }]; NULL or [] = the default rule
)
MyProc:BEGIN
    -- PICK A MEMBER AND CHARGES BY HAND (PLAN §4.5 step 2: "the treasurer picks a member and charges";
    -- task 14): THE TREASURER OR THE PRESIDENT, for an incoming line that is suggested or unmatched. The
    -- charges and amounts picked (each open, at most what is open, together at most the line's amount:
    -- PaymentMake checks; 117641) -- or none: the default rule (BankAllocationDefault: the oldest open
    -- charges, the rest a credit). What the picked charges leave pays the member's other open charges
    -- (the credit rule), only the rest stays as credit. The payer is remembered for the member.
    -- Audited by the controller (statements.line-assign).
    -- Codes: 117635 | 117002 | 117003 | 117004 | 117636 | 117637 not a member of that club | 117641 | 117010.
    -- Sets: line, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, mypayment, mystatement INT UNSIGNED DEFAULT 0;
    DECLARE mylinestatus, myafter VARCHAR(12) DEFAULT '';
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myamount, myrest BIGINT DEFAULT 0;
    DECLARE myjson JSON DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBankLineAssign: ', IFNULL(@myerr, '')), 100));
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
    IF mydir <> 'in' OR mylinestatus NOT IN ('suggested', 'unmatched') THEN
        SELECT 117636 AS exit_code; LEAVE MyProc;
    END IF;
    SET mymember = IFNULL((SELECT m.`MemberID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID AND m.`ClubID` = myclub LIMIT 1), 0);
    IF mymember = 0 THEN
        SELECT 117637 AS exit_code; LEAVE MyProc;
    END IF;
    SET myamount = IFNULL((SELECT t.`AmountCents` FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID), 0);
    START TRANSACTION;
    IF _Allocations IS NULL OR JSON_LENGTH(_Allocations) = 0 THEN
        CALL `BankAllocationDefault`(mymember, 0, myamount, myjson, myrest);
    ELSE
        SET myjson = _Allocations;
    END IF;
    CALL `BankLinePay`(_TransactionID, mymember, myjson, 'manual', _UserID, mybyname, 0, mypayment, mycode);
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
