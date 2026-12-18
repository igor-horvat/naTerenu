USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryBooksGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryBooksGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _From   DATE,
    IN _To     DATE
)
MyProc:BEGIN
    -- THE BOOKS OF A SINGLE-ENTRY CLUB (knjiga blagajne, knjiga primitaka i izdataka; PLAN §4.14 step 6, §3.1 step 2, §5.9;
    -- task 23): everything the two books print for a period, read only. THE TREASURER OR THE PRESIDENT, an (Uprava) feature
    -- (TreasuryAccess: ClubPlanCheck 2 -> ClubEffectivePlanGet). The API (books/booksRules.ts) numbers the rows, carries the
    -- balance, sums by type, lays out the pages and works out the checks; this proc only selects.
    --   THE GATE: the two books are SINGLE-ENTRY books (ClubTaxSwitchesGet's OffersBooks): a club with double-entry
    --   bookkeeping gets 117951 -- its accountant takes the entries' export instead (ClubTreasuryExportGet).
    --   THE PERIOD: within ONE calendar year, From <= To (117952): the books close at the year's end (PNR čl. 54 st. 7), and the
    --   rows are numbered from the year's first day, so a period prints the same numbers as the whole year.
    --   THE CASH BOX'S START: BookStart = 1 January, or the cash box's opening day when that is later; StartCents = its balance
    --   at the start of that day (the opening, plus every cash movement from the opening day up to the year) -- the balance the
    --   book carries in. The same sums as TreasuryCashDaysFill / ClubTreasuryMonthClose (a transfer: - out of, + into).
    --   THE ENTRIES: every entry of the club from 1 January of the period's year to _To (all accounts, storno pairs and
    --   suggested ones included), with the statement its line came from and, for a storno, the document it reverses.
    --   THE CONFIRMATION: AppConfig books_confirmed_<book> = the version of the book's columns the accountant confirmed
    --   (missing or '' = "Nacrt"; our admin sets it).
    -- Every DATE leaves as a 'YYYY-MM-DD' string.
    -- Codes: 117001 | 117002 | 117401 | 117951 double-entry | 117952 the period.
    -- Sets: club, confirm, cash, accounts, types, entries, statements.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myplain, myoffers, myfiscal TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycash INT UNSIGNED DEFAULT 0;
    DECLARE myopen BIGINT DEFAULT 0;
    DECLARE myopenday DATE DEFAULT NULL;
    DECLARE myyear0 DATE DEFAULT NULL;
    DECLARE mystart DATE DEFAULT NULL;
    DECLARE mystartcents BIGINT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `TreasuryAccess`(_UserID, _ClubID, 0, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubTaxSwitchesGet`(_ClubID, myplain, myoffers, myfiscal);
    IF IFNULL(myoffers, 0) = 0 THEN
        SELECT 117951 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _From > _To OR YEAR(_From) <> YEAR(_To) THEN
        SELECT 117952 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(_ClubID);
    SET myyear0 = MAKEDATE(YEAR(_From), 1);
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'cash' LIMIT 1), 0);
    CALL `TreasuryAccountOpening`(mycash, myopen, myopenday);
    IF myopenday IS NOT NULL AND myopenday > myyear0 THEN
        SET mystart = myopenday, mystartcents = IFNULL(myopen, 0);
    ELSE
        SET mystart = myyear0;
        SET mystartcents = IFNULL(myopen, 0) + IFNULL((
            SELECT CAST(SUM(CASE WHEN e.`AccountID` = mycash AND e.`Kind` = 'in' THEN e.`AmountCents`
                                 WHEN e.`AccountID` = mycash THEN -e.`AmountCents`
                                 ELSE e.`AmountCents` END) AS SIGNED)
            FROM `TreasuryEntries` e
            WHERE (e.`AccountID` = mycash OR e.`ToAccountID` = mycash)
              AND e.`EntryDate` >= IFNULL(myopenday, '1000-01-01') AND e.`EntryDate` < myyear0), 0);
    END IF;

    SELECT 'club' AS _set, c.`ClubID`, c.`Status`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`RnoNumber`, c.`ActivityCode`, c.`Address`, c.`PostalCode`, c.`City`,
        c.`Bookkeeping`, myoffers AS `OffersBooks`, myfiscal AS `FiscalNotice`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'confirm' AS _set, k.`ConfigKey`, k.`ConfigValue`, DATE_FORMAT(k.`DateLC`, '%Y-%m-%d') AS `Since`
        FROM `AppConfig` k WHERE k.`ConfigKey` LIKE 'books\_confirmed\_%';
    SELECT 'cash' AS _set, mycash AS `AccountID`, CAST(IFNULL(myopen, 0) AS SIGNED) AS `OpeningCents`, DATE_FORMAT(myopenday, '%Y-%m-%d') AS `OpeningDate`,
        DATE_FORMAT(mystart, '%Y-%m-%d') AS `BookStart`, CAST(mystartcents AS SIGNED) AS `StartCents`;
    SELECT 'accounts' AS _set, a.`AccountID`, a.`Kind`, a.`BankAccountID`, b.`Iban`, b.`BankName`, IF(a.`Kind` = 'cash', 1, IFNULL(b.`Active`, 0)) AS `Active`,
        DATE_FORMAT(IF(a.`Kind` = 'cash', a.`OpeningDate`, b.`OpeningDate`), '%Y-%m-%d') AS `OpeningDate`,
        DATE_FORMAT(IFNULL(IF(a.`Kind` = 'cash', a.`OpeningDate`, b.`OpeningDate`),
            (SELECT MIN(e.`EntryDate`) FROM `TreasuryEntries` e WHERE e.`AccountID` = a.`AccountID` OR e.`ToAccountID` = a.`AccountID`)), '%Y-%m-%d') AS `StartDay`,
        (SELECT MAX(mc.`Month`) FROM `MonthClosings` mc WHERE mc.`AccountID` = a.`AccountID`) AS `LastClosedMonth`,
        DATE_FORMAT((SELECT MAX(IFNULL(s.`ToDate`, (SELECT MAX(t.`BookingDate`) FROM `BankTransactions` t WHERE t.`StatementID` = s.`StatementID`)))
                     FROM `BankStatements` s WHERE s.`BankAccountID` = a.`BankAccountID`), '%Y-%m-%d') AS `StatementsTo`,
        DATE_FORMAT((SELECT MAX(t.`BookingDate`) FROM `BankTransactions` t WHERE t.`BankAccountID` = a.`BankAccountID`), '%Y-%m-%d') AS `LastLineDay`
        FROM `TreasuryAccounts` a LEFT JOIN `ClubBankAccounts` b ON b.`BankAccountID` = a.`BankAccountID`
        WHERE a.`ClubID` = _ClubID ORDER BY a.`Kind` = 'bank', a.`AccountID`;
    SELECT 'types' AS _set, t.`Direction`, t.`Code`, t.`NameHr`, t.`NameEn`, t.`Sort`, t.`Active` FROM `TreasuryTypes` t ORDER BY t.`Direction`, t.`Sort`, t.`Code`;
    SELECT 'entries' AS _set, e.`EntryID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, e.`AccountID`, e.`ToAccountID`, e.`Kind`, e.`AmountCents`, e.`Type`,
        e.`Status`, e.`Source`, e.`Description`, e.`PartnerName`, e.`DocumentNo`, e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`,
        t.`StatementID`, IFNULL(s.`StatementNo`, '') AS `StatementNo`, e.`StornoOfEntryID`,
        IF(o.`CashDocKind` IS NULL, '', CONCAT(IF(o.`CashDocKind` = 'uplatnica', 'U', 'I'), '-', o.`CashDocNo`, '/', o.`CashDocYear`)) AS `StornoOfDoc`,
        DATE_FORMAT(o.`EntryDate`, '%Y-%m-%d') AS `StornoOfDate`, IFNULL(o.`StornoReason`, '') AS `StornoReason`
        FROM `TreasuryEntries` e
        LEFT JOIN `BankTransactions` t ON t.`TransactionID` = e.`TransactionID`
        LEFT JOIN `BankStatements` s ON s.`StatementID` = t.`StatementID`
        LEFT JOIN `TreasuryEntries` o ON o.`EntryID` = e.`StornoOfEntryID`
        WHERE e.`ClubID` = _ClubID AND e.`EntryDate` BETWEEN myyear0 AND _To
        ORDER BY e.`EntryDate`, e.`EntryID`;
    -- the statements that touch the period, each against the account's statement before it (task 14's GapBefore: the balance
    -- does not carry on, or the bank's numbers are not consecutive -> a statement is missing)
    SELECT 'statements' AS _set, x.`StatementID`, x.`AccountID`, x.`StatementNo`, DATE_FORMAT(x.`FromDay`, '%Y-%m-%d') AS `FromDay`,
        DATE_FORMAT(x.`ToDay`, '%Y-%m-%d') AS `ToDay`, x.`OpeningCents`, x.`PrevClosingCents`, DATE_FORMAT(x.`PrevToDate`, '%Y-%m-%d') AS `PrevToDate`,
        CASE WHEN x.`PrevStatementID` IS NULL THEN 0
             WHEN x.`OpeningCents` IS NOT NULL AND x.`PrevClosingCents` IS NOT NULL AND x.`OpeningCents` <> x.`PrevClosingCents` THEN 1
             WHEN x.`SeqNo` IS NOT NULL AND x.`PrevSeqNo` IS NOT NULL AND x.`SeqNo` <> x.`PrevSeqNo` + 1 THEN 1
             ELSE 0 END AS `GapBefore`
        FROM (
            SELECT s.`StatementID`, a.`AccountID`, s.`StatementNo`, s.`SeqNo`, IFNULL(s.`FromDate`, c.`FirstDay`) AS `FromDay`, IFNULL(s.`ToDate`, c.`LastDay`) AS `ToDay`,
                s.`OpeningCents`, s.`ClosingCents`,
                LAG(s.`StatementID`) OVER w AS `PrevStatementID`, LAG(s.`ClosingCents`) OVER w AS `PrevClosingCents`, LAG(s.`ToDate`) OVER w AS `PrevToDate`,
                LAG(s.`SeqNo`) OVER w AS `PrevSeqNo`
            FROM `BankStatements` s
            INNER JOIN `TreasuryAccounts` a ON a.`BankAccountID` = s.`BankAccountID` AND a.`ClubID` = _ClubID
            LEFT JOIN (SELECT t.`StatementID`, MIN(t.`BookingDate`) AS `FirstDay`, MAX(t.`BookingDate`) AS `LastDay`
                       FROM `BankTransactions` t WHERE t.`ClubID` = _ClubID GROUP BY t.`StatementID`) c ON c.`StatementID` = s.`StatementID`
            WHERE s.`ClubID` = _ClubID
            WINDOW w AS (PARTITION BY s.`BankAccountID` ORDER BY IFNULL(s.`FromDate`, c.`FirstDay`), s.`StatementID`)
        ) x
        WHERE IFNULL(x.`ToDay`, x.`FromDay`) >= _From AND IFNULL(x.`FromDay`, x.`ToDay`) <= _To
        ORDER BY x.`AccountID`, x.`FromDay`, x.`StatementID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
