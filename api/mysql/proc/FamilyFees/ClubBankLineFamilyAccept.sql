USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBankLineFamilyAccept`;
DELIMITER $$
CREATE PROCEDURE `ClubBankLineFamilyAccept`(
    IN _UserID         INT UNSIGNED,
    IN _TransactionID  INT UNSIGNED,
    IN _CreditMemberID INT UNSIGNED     -- whose credit the rest is (a member of the slip); 0 = the default
)
MyProc:BEGIN
    -- THE TREASURER CONFIRMS A FAMILY LINE (task 77, PLAN §4.22 step 2): the treasurer or the president, after seeing the split
    -- (ClubStatementGet: allocations with the members, familyMembers). The split is worked out again NOW (as Accept does), the
    -- rest goes to the member picked. ClubBankLineAccept of a family line comes here with 0. POST /bank-lines/:id/accept-family.
    -- Codes: 117635 | 117002 | 117003 | 117004 | 117636 not a suggested family line | 118166 not a member of the slip | 118165 | 117641 | 117010.
    -- Sets: line { TransactionID, StatementID, ClubID, Status, MatchKind, PaymentID, PaymentGroupID, SuggestMemberID, AmountCents }, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mygroup, myslip, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mylinestatus VARCHAR(12) DEFAULT '';
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE myfamilyno INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBankLineFamilyAccept: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT t.`ClubID`, t.`Status`, t.`Direction`, IFNULL(t.`RefFamilyNo`, 0) INTO myclub, mylinestatus, mydir, myfamilyno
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
    IF mydir <> 'in' OR mylinestatus <> 'suggested' OR myfamilyno = 0 THEN
        SELECT 117636 AS exit_code; LEAVE MyProc;
    END IF;
    SET myslip = IFNULL((SELECT f.`FamilySlipID` FROM `FamilySlips` f WHERE f.`ClubID` = myclub AND f.`No` = myfamilyno LIMIT 1), 0);
    IF myslip = 0 THEN
        SELECT 118165 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_CreditMemberID, 0) > 0
       AND NOT EXISTS (SELECT 1 FROM `FamilySlipCharges` fc WHERE fc.`FamilySlipID` = myslip AND fc.`MemberID` = _CreditMemberID) THEN
        SELECT 118166 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `BankLineFamilyPay`(_TransactionID, IFNULL(_CreditMemberID, 0), _UserID, mybyname, 0, mygroup, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'line' AS _set, t.`TransactionID`, t.`StatementID`, t.`ClubID`, t.`Status`, t.`MatchKind`, t.`PaymentID`, t.`PaymentGroupID`, t.`SuggestMemberID`,
        t.`AmountCents`, t.`NotFeeType`, t.`Note`
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    SET mymember = IFNULL((SELECT MIN(p.`MemberID`) FROM `Payments` p WHERE p.`GroupID` = mygroup), 0);
    WHILE mymember > 0 DO
        CALL `MemberFeeWatchersFill`(mymember);
        SET mymember = IFNULL((SELECT MIN(p.`MemberID`) FROM `Payments` p WHERE p.`GroupID` = mygroup AND p.`MemberID` > mymember), 0);
    END WHILE;
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
