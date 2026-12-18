USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryEntryGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryEntryGet`(
    IN _UserID  INT UNSIGNED,
    IN _EntryID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE ENTRY (PLAN §4.14; task 22): THE TREASURER AND THE PRESIDENT of ITS club (the club comes from the row, never from the
    -- request). With its accounts, member, attachments, its storno pair, the statement line and the payment it came from, the
    -- club's header (the cash document's PDF), what may be done with it (`Locked`: its month is closed; `CanStorno`, `CanEdit`),
    -- and for a SUGGESTED expense the hand-typed transfers it may be (a withdrawal into the cash box).
    -- PartnerOibEnc goes to the API, which opens it (and never logs it).
    -- Codes: 117921 no such entry of a club of yours (a 403) | 117002 | 117401.
    -- Sets: entry, files, pair, line, payment, club, transfers.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myacc, mytoacc, mycash INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT e.`ClubID`, e.`AccountID`, IFNULL(e.`ToAccountID`, 0) INTO myclub, myacc, mytoacc FROM `TreasuryEntries` e WHERE e.`EntryID` = _EntryID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccess`(_UserID, myclub, 0, mycode);
    IF mycode = 117001 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
    SELECT 'entry' AS _set, e.`EntryID`, e.`ClubID`, e.`AccountID`, a.`Kind` AS `AccountKind`, ba.`Iban` AS `AccountIban`, ba.`BankName` AS `AccountBank`,
        e.`ToAccountID`, ta.`Kind` AS `ToAccountKind`, tb.`Iban` AS `ToAccountIban`, tb.`BankName` AS `ToAccountBank`,
        DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, e.`Kind`, e.`AmountCents`, e.`Type`, tt.`NameHr` AS `TypeNameHr`, tt.`NameEn` AS `TypeNameEn`, e.`Status`, e.`Source`, e.`Description`, e.`PartnerName`,
        e.`PartnerOibEnc`, e.`DocumentNo`, e.`MemberID`, m.`MemberNo`, TRIM(CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, ''))) AS `MemberName`,
        e.`PaymentID`, e.`TransactionID`, e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`, e.`StornoOfEntryID`, e.`StornoByEntryID`, e.`StornoReason`,
        e.`CreatedByName`, e.`CreatedAt`, e.`UpdatedByName`, e.`UpdatedAt`,
        IF(EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` IN (e.`AccountID`, IFNULL(e.`ToAccountID`, 0)) AND mc.`Month` >= DATE_FORMAT(e.`EntryDate`, '%Y%m')), 1, 0) AS `Locked`,
        IF(e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL AND e.`Source` <> 'payment' AND e.`Status` = 'booked', 1, 0) AS `CanStorno`
        FROM `TreasuryEntries` e
        INNER JOIN `TreasuryAccounts` a ON a.`AccountID` = e.`AccountID`
        LEFT JOIN `ClubBankAccounts` ba ON ba.`BankAccountID` = a.`BankAccountID`
        LEFT JOIN `TreasuryAccounts` ta ON ta.`AccountID` = e.`ToAccountID`
        LEFT JOIN `ClubBankAccounts` tb ON tb.`BankAccountID` = ta.`BankAccountID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = e.`MemberID`
        LEFT JOIN `TreasuryTypes` tt ON tt.`Direction` = IF(e.`Kind` = 'in', 'in', 'out') AND tt.`Code` = e.`Type` AND e.`Type` <> ''
        WHERE e.`EntryID` = _EntryID;
    SELECT 'files' AS _set, f.`FileID`, f.`EntryID`, f.`FileName`, f.`MimeType`, f.`Bytes`, f.`UploadedByName`, f.`CreatedAt`
        FROM `TreasuryFiles` f WHERE f.`EntryID` = _EntryID ORDER BY f.`FileID`;
    SELECT 'pair' AS _set, p.`EntryID`, DATE_FORMAT(p.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, p.`AmountCents`, p.`CashDocKind`, p.`CashDocYear`, p.`CashDocNo`,
        p.`StornoReason`, p.`CreatedByName`, IF(p.`EntryID` = e.`StornoOfEntryID`, 'original', 'storno') AS `Role`
        FROM `TreasuryEntries` e INNER JOIN `TreasuryEntries` p ON p.`EntryID` IN (e.`StornoOfEntryID`, e.`StornoByEntryID`)
        WHERE e.`EntryID` = _EntryID;
    SELECT 'line' AS _set, t.`TransactionID`, t.`StatementID`, DATE_FORMAT(t.`BookingDate`, '%Y-%m-%d') AS `BookingDate`, t.`Direction`, t.`AmountCents`,
        t.`PartyName`, t.`Description`, t.`Reference`, t.`Status`, t.`NotFeeType`
        FROM `TreasuryEntries` e INNER JOIN `BankTransactions` t ON t.`TransactionID` = e.`TransactionID` WHERE e.`EntryID` = _EntryID;
    SELECT 'payment' AS _set, p.`PaymentID`, p.`Method`, p.`Status`, p.`AmountCents`, DATE_FORMAT(p.`PaidOn`, '%Y-%m-%d') AS `PaidOn`, p.`ConfirmationNo`, p.`ConfirmationYear`
        FROM `TreasuryEntries` e INNER JOIN `Payments` p ON p.`PaymentID` = e.`PaymentID` WHERE e.`EntryID` = _EntryID;
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`, c.`RnoNumber`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    -- a suggested expense of a bank line: the hand-typed withdrawals (bank -> cash) of the same amount it may be
    SELECT 'transfers' AS _set, x.`EntryID`, DATE_FORMAT(x.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, x.`AmountCents`, x.`Description`, x.`CashDocKind`, x.`CashDocYear`, x.`CashDocNo`
        FROM `TreasuryEntries` e INNER JOIN `TreasuryEntries` x
            ON x.`ClubID` = e.`ClubID` AND x.`Kind` = 'transfer' AND x.`AccountID` = e.`AccountID` AND x.`ToAccountID` = mycash AND x.`AmountCents` = e.`AmountCents`
           AND x.`TransactionID` IS NULL AND x.`StornoOfEntryID` IS NULL AND x.`StornoByEntryID` IS NULL
        WHERE e.`EntryID` = _EntryID AND e.`Status` = 'suggested'
        ORDER BY ABS(DATEDIFF(x.`EntryDate`, e.`EntryDate`)), x.`EntryID` LIMIT 10;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
