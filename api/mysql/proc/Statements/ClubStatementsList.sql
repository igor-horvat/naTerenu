USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatementsList`;
DELIMITER $$
CREATE PROCEDURE `ClubStatementsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- "IZVADCI I UPLATE" (PLAN §4.5 steps 1 and 7; task 14): THE TREASURER OR THE PRESIDENT. The club's
    -- accounts, the remembered CSV mappings and the imported statements, newest first, each with its
    -- lines by status and THE BALANCE CHECK:
    --   BalanceOk   the statement's own: Opening + its booked credits - debits = Closing (1 / 0; NULL = the
    --               file had no balances, a CSV usually)
    --   GapBefore   against the account's statement before it (by period): its closing balance is not this
    --               one's opening, or the bank's numbers are not consecutive -> A STATEMENT IS MISSING
    --               (1); 0 = it follows on, or nothing to compare
    -- Codes: 117001 | 117002.
    -- Sets: club { ClubID, Status }, accounts, statements (at most 500), totals { Suggested, Unmatched,
    --       Outgoing, NotFee, Matched }, mappings.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, _ClubID AS `ClubID`, mystatus AS `Status`;
    SELECT 'accounts' AS _set, b.`BankAccountID`, b.`Iban`, b.`BankName`, b.`HolderName`, b.`IsDefault`, b.`Active`,
        (SELECT COUNT(*) FROM `BankStatements` s WHERE s.`BankAccountID` = b.`BankAccountID`) AS `Statements`,
        (SELECT MAX(IFNULL(s.`ToDate`, DATE(s.`ImportedAt`))) FROM `BankStatements` s WHERE s.`BankAccountID` = b.`BankAccountID`) AS `LastDay`,
        (SELECT MAX(s.`ImportedAt`) FROM `BankStatements` s WHERE s.`BankAccountID` = b.`BankAccountID`) AS `LastImportAt`
        FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID ORDER BY b.`IsDefault` DESC, b.`BankAccountID`;
    SELECT 'statements' AS _set, x.`StatementID`, x.`BankAccountID`, x.`Iban`, x.`Format`, x.`FileName`, x.`StatementNo`, x.`SeqNo`, x.`FromDate`, x.`ToDate`,
        x.`FirstDay`, x.`LastDay`, x.`OpeningCents`, x.`ClosingCents`, x.`CreditCents`, x.`DebitCents`, x.`LinesInFile`, x.`LinesNew`, x.`LinesKnown`, x.`LinesSkipped`,
        x.`Matched`, x.`Suggested`, x.`Unmatched`, x.`NotFee`, x.`Ignored`, x.`Outgoing`, x.`ImportedByName`, x.`ImportedAt`,
        CASE WHEN x.`OpeningCents` IS NULL OR x.`ClosingCents` IS NULL THEN NULL
             WHEN x.`OpeningCents` + CAST(x.`CreditCents` AS SIGNED) - CAST(x.`DebitCents` AS SIGNED) = x.`ClosingCents` THEN 1 ELSE 0 END AS `BalanceOk`,
        x.`PrevStatementID`, x.`PrevClosingCents`, x.`PrevToDate`, x.`PrevSeqNo`,
        CASE WHEN x.`PrevStatementID` IS NULL THEN 0
             WHEN x.`OpeningCents` IS NOT NULL AND x.`PrevClosingCents` IS NOT NULL AND x.`OpeningCents` <> x.`PrevClosingCents` THEN 1
             WHEN x.`SeqNo` IS NOT NULL AND x.`PrevSeqNo` IS NOT NULL AND x.`SeqNo` <> x.`PrevSeqNo` + 1 THEN 1
             ELSE 0 END AS `GapBefore`
        FROM (
            SELECT s.`StatementID`, s.`BankAccountID`, s.`Iban`, s.`Format`, s.`FileName`, s.`StatementNo`, s.`SeqNo`, s.`FromDate`, s.`ToDate`,
                c.`FirstDay`, c.`LastDay`, s.`OpeningCents`, s.`ClosingCents`, s.`CreditCents`, s.`DebitCents`, s.`LinesInFile`, s.`LinesNew`, s.`LinesKnown`,
                s.`LinesSkipped`, CAST(IFNULL(c.`Matched`, 0) AS UNSIGNED) AS `Matched`, CAST(IFNULL(c.`Suggested`, 0) AS UNSIGNED) AS `Suggested`, CAST(IFNULL(c.`Unmatched`, 0) AS UNSIGNED) AS `Unmatched`,
                CAST(IFNULL(c.`NotFee`, 0) AS UNSIGNED) AS `NotFee`, CAST(IFNULL(c.`Ignored`, 0) AS UNSIGNED) AS `Ignored`, CAST(IFNULL(c.`Outgoing`, 0) AS UNSIGNED) AS `Outgoing`, s.`ImportedByName`, s.`ImportedAt`,
                LAG(s.`StatementID`) OVER w AS `PrevStatementID`, LAG(s.`ClosingCents`) OVER w AS `PrevClosingCents`, LAG(s.`ToDate`) OVER w AS `PrevToDate`,
                LAG(s.`SeqNo`) OVER w AS `PrevSeqNo`
            FROM `BankStatements` s
            LEFT JOIN (SELECT t.`StatementID`, MIN(t.`BookingDate`) AS `FirstDay`, MAX(t.`BookingDate`) AS `LastDay`,
                           CAST(SUM(t.`Status` = 'matched') AS UNSIGNED) AS `Matched`, CAST(SUM(t.`Status` = 'suggested') AS UNSIGNED) AS `Suggested`,
                           CAST(SUM(t.`Status` = 'unmatched') AS UNSIGNED) AS `Unmatched`, CAST(SUM(t.`Status` = 'not_fee') AS UNSIGNED) AS `NotFee`,
                           CAST(SUM(t.`Status` = 'ignored') AS UNSIGNED) AS `Ignored`, CAST(SUM(t.`Status` = 'outgoing') AS UNSIGNED) AS `Outgoing`
                       FROM `BankTransactions` t WHERE t.`ClubID` = _ClubID GROUP BY t.`StatementID`) c ON c.`StatementID` = s.`StatementID`
            WHERE s.`ClubID` = _ClubID
            WINDOW w AS (PARTITION BY s.`BankAccountID` ORDER BY IFNULL(s.`FromDate`, c.`FirstDay`), s.`StatementID`)
        ) x
        ORDER BY x.`ImportedAt` DESC, x.`StatementID` DESC
        LIMIT 500;
    SELECT 'totals' AS _set,
        CAST(IFNULL(SUM(t.`Status` = 'suggested'), 0) AS UNSIGNED) AS `Suggested`, CAST(IFNULL(SUM(t.`Status` = 'unmatched'), 0) AS UNSIGNED) AS `Unmatched`,
        CAST(IFNULL(SUM(t.`Status` = 'outgoing'), 0) AS UNSIGNED) AS `Outgoing`, CAST(IFNULL(SUM(t.`Status` = 'not_fee'), 0) AS UNSIGNED) AS `NotFee`,
        CAST(IFNULL(SUM(t.`Status` = 'matched'), 0) AS UNSIGNED) AS `Matched`
        FROM `BankTransactions` t WHERE t.`ClubID` = _ClubID;
    SELECT 'mappings' AS _set, k.`MappingID`, k.`BankName`, k.`Headers`, k.`Columns`, k.`HeaderRow`, k.`UpdatedByName`, k.`DateLC` AS `UpdatedAt`
        FROM `CsvMappings` k WHERE k.`ClubID` = _ClubID ORDER BY k.`DateLC` DESC;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
