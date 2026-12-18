USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBankLineNotFee`;
DELIMITER $$
CREATE PROCEDURE `ClubBankLineNotFee`(
    IN _UserID        INT UNSIGNED,
    IN _TransactionID INT UNSIGNED,
    IN _Type          VARCHAR(12),     -- ticket | bar | rental | sponsorship | donation | grant | other | transfer
    IN _Note          VARCHAR(300),
    IN _LinkEntryID   INT UNSIGNED     -- 'transfer': the hand-typed deposit it is (0 = the only one that fits, else a new one)
)
MyProc:BEGIN
    -- "NOT A FEE" (PLAN §4.5 step 2: "a grant, a sponsor, a donation: it becomes a treasury income
    -- entry with its type", §4.14; task 14): THE TREASURER OR THE PRESIDENT, for an incoming line that is
    -- suggested or unmatched. The line keeps the INCOME TYPE (NotFeeType) and a note, and IN THE SAME TRANSACTION gets its
    -- treasury entry (task 22, TreasuryLineEntryMake): an income of that type on the account -- or, 'transfer', the DEPOSIT
    -- FROM THE CASH BOX (the hand-typed transfer linked, else one made from the line). No payment, no member.
    -- Audited by the controller (statements.line-not-fee). Undone with ClubBankLineReopen.
    -- Codes: 117635 | 117002 | 117003 | 117004 | 117636 | 117638 not an income type | 117942 that transfer does not fit | 117010.
    -- Sets: line, watchers (none).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, mypayment, mystatement, myentry INT UNSIGNED DEFAULT 0;
    DECLARE mylinestatus, myafter VARCHAR(12) DEFAULT '';
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBankLineNotFee: ', IFNULL(@myerr, '')), 100));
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
    IF IFNULL(_Type, '') NOT IN ('ticket', 'bar', 'rental', 'sponsorship', 'donation', 'grant', 'other', 'transfer') THEN
        SELECT 117638 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `BankTransactions` SET `Status` = 'not_fee', `NotFeeType` = _Type, `Note` = LEFT(TRIM(IFNULL(_Note, '')), 300), `MatchKind` = '',
           `SuggestMemberID` = NULL, `SuggestChargeID` = NULL, `Suggestion` = NULL,
           `DecidedByUserID` = _UserID, `DecidedByName` = mybyname, `DecidedAt` = NOW()
        WHERE `TransactionID` = _TransactionID;
    CALL `TreasuryLineEntryMake`(_TransactionID, 'auto', IFNULL(_LinkEntryID, 0), _UserID, mybyname, myentry, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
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
