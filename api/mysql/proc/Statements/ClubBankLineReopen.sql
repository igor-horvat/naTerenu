USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBankLineReopen`;
DELIMITER $$
CREATE PROCEDURE `ClubBankLineReopen`(
    IN _UserID        INT UNSIGNED,
    IN _TransactionID INT UNSIGNED
)
MyProc:BEGIN
    -- TAKE BACK "NOT A FEE" OR "IGNORED" (task 14): THE TREASURER OR THE PRESIDENT. The line is matched
    -- again (BankLineMatch) -- AutoOff is set first, so a line decided by hand once is only ever
    -- SUGGESTED from now on, never paid without a click. A line with its treasury entry (task 22) gives it back
    -- in the same transaction (TreasuryLineTakeBack: an entry made from the line is STORNO'D, a hand-typed
    -- transfer only unlinked). A matched line is undone through its payment (ClubPaymentUndo).
    -- Audited by the controller (statements.line-reopen).
    -- Codes: 117635 | 117002 | 117003 | 117004 | 117636 | 117010.
    -- Sets: line, watchers (none).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, mypayment, mystatement INT UNSIGNED DEFAULT 0;
    DECLARE mylinestatus, myafter VARCHAR(12) DEFAULT '';
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBankLineReopen: ', IFNULL(@myerr, '')), 100));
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
    IF mylinestatus NOT IN ('not_fee', 'ignored') THEN
        SELECT 117636 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `TreasuryLineTakeBack`(_TransactionID, _UserID, mybyname, 'Stavka izvoda vraćena');
    UPDATE `BankTransactions` SET `Status` = 'unmatched', `NotFeeType` = '', `Note` = '', `AutoOff` = 1,
           `DecidedByUserID` = _UserID, `DecidedByName` = mybyname, `DecidedAt` = NOW()
        WHERE `TransactionID` = _TransactionID;
    CALL `BankLineMatch`(_TransactionID, _UserID, mybyname, myafter);
    COMMIT;
    SELECT 'line' AS _set, t.`TransactionID`, t.`StatementID`, t.`ClubID`, t.`Status`, t.`MatchKind`, t.`PaymentID`, t.`SuggestMemberID`, t.`AmountCents`,
        t.`NotFeeType`, t.`Note`, t.`TreasuryEntryID`, p.`MemberID` AS `PaidMemberID`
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
