USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryExportGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryExportGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _From   DATE,
    IN _To     DATE
)
MyProc:BEGIN
    -- FOR THE ACCOUNTANT (PLAN §4.14 step 7, §5.9, §5.12; task 22): EVERY ENTRY of a period -- all accounts, storno pairs,
    -- suggested ones -- with every column, in date order, and the attachments to put in the ZIP. THE TREASURER OR THE PRESIDENT;
    -- an (Uprava) feature (TreasuryAccess: ClubPlanCheck 2 -> ClubEffectivePlanGet). The API writes the CSV (`;`, cells that
    -- start with = + - @ escaped), the Excel and the ZIP, and audits the export (treasury.export). PartnerOibEnc is opened by
    -- the API (the accountant's copy carries the OIB of a bill's partner).
    -- Codes: 117001 | 117002 | 117401 | 117943 the period.
    -- Sets: club, accounts, entries, files.
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `TreasuryAccess`(_UserID, _ClubID, 0, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _From > _To OR DATEDIFF(_To, _From) > 1100 THEN
        SELECT 117943 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(_ClubID);
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`RnoNumber`, c.`ActivityCode`, c.`Address`, c.`PostalCode`, c.`City`, c.`Bookkeeping`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'accounts' AS _set, a.`AccountID`, a.`Kind`, b.`Iban`, b.`BankName`
        FROM `TreasuryAccounts` a LEFT JOIN `ClubBankAccounts` b ON b.`BankAccountID` = a.`BankAccountID` WHERE a.`ClubID` = _ClubID ORDER BY a.`Kind` = 'bank', a.`AccountID`;
    SELECT 'entries' AS _set, e.`EntryID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, e.`AccountID`, e.`ToAccountID`, e.`Kind`, e.`AmountCents`, e.`Type`, tt.`NameHr` AS `TypeNameHr`,
        e.`Status`, e.`Source`, e.`Description`, e.`PartnerName`, e.`PartnerOibEnc`, e.`DocumentNo`, m.`MemberNo`,
        TRIM(CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, ''))) AS `MemberName`, e.`PaymentID`, e.`TransactionID`, t.`BankRef`,
        e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`, e.`StornoOfEntryID`, e.`StornoByEntryID`, e.`StornoReason`, e.`CreatedByName`,
        DATE_FORMAT(e.`CreatedAt`, '%Y-%m-%d %H:%i') AS `CreatedAt`
        FROM `TreasuryEntries` e
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = e.`MemberID`
        LEFT JOIN `BankTransactions` t ON t.`TransactionID` = e.`TransactionID`
        LEFT JOIN `TreasuryTypes` tt ON tt.`Direction` = IF(e.`Kind` = 'in', 'in', 'out') AND tt.`Code` = e.`Type` AND e.`Type` <> ''
        WHERE e.`ClubID` = _ClubID AND e.`EntryDate` BETWEEN _From AND _To
        ORDER BY e.`EntryDate`, e.`EntryID`;
    SELECT 'files' AS _set, f.`FileID`, f.`EntryID`, f.`S3Key`, f.`FileName`, f.`MimeType`, f.`Bytes`
        FROM `TreasuryFiles` f INNER JOIN `TreasuryEntries` e ON e.`EntryID` = f.`EntryID`
        WHERE e.`ClubID` = _ClubID AND e.`EntryDate` BETWEEN _From AND _To
        ORDER BY e.`EntryDate`, e.`EntryID`, f.`FileID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
