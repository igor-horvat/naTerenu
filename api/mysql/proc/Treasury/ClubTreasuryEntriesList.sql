USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryEntriesList`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryEntriesList`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _AccountID INT UNSIGNED,      -- 0 = every account
    IN _Kind      VARCHAR(8),        -- '' | in | out | transfer
    IN _Type      VARCHAR(20),       -- '' | a type's code
    IN _Status    VARCHAR(10),       -- '' | booked | suggested
    IN _From      DATE,              -- NULL = from the first entry
    IN _To        DATE,              -- NULL = up to the last entry
    IN _Search    VARCHAR(60)        -- description, partner, the bill's number, the member's name
)
MyProc:BEGIN
    -- BLAGAJNA'S ENTRIES (PLAN §4.14; task 22): THE TREASURER AND THE PRESIDENT (TreasuryAccess), with filters -- account, kind,
    -- type, state, period, a word -- in DATE ORDER (the book's order: EntryDate, EntryID), at most 3000. With ONE ACCOUNT picked
    -- every row carries its MOVEMENT on that account (+ in, - out; a transfer + into it, - out of it) and THE ACCOUNT'S BALANCE
    -- AFTER IT (all of the account's entries from its opening, not only the shown ones: a running balance). `Locked` = the
    -- entry's month is closed for its account. Totals of what is shown: receipts (in) and expenditures (out) -- TRANSFERS IN
    -- NEITHER (twin: treasuryRules.ts periodTotals) -- and for one account the balance before the period and at its end.
    -- Codes: 117001 | 117002 | 117401 | 117922 not an account of the club.
    -- Sets: entries, totals.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myopening, mybefore, myupto BIGINT DEFAULT 0;
    DECLARE myopendate DATE DEFAULT NULL;
    DECLARE myacc INT UNSIGNED DEFAULT IFNULL(_AccountID, 0);
    DECLARE mysearch VARCHAR(62) DEFAULT CONCAT('%', REPLACE(REPLACE(TRIM(IFNULL(_Search, '')), '%', ''), '_', ''), '%');
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `TreasuryAccess`(_UserID, _ClubID, 0, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(_ClubID);
    IF myacc > 0 AND NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`AccountID` = myacc AND a.`ClubID` = _ClubID) THEN
        SELECT 117922 AS exit_code; LEAVE MyProc;
    END IF;
    IF myacc > 0 THEN
        CALL `TreasuryAccountOpening`(myacc, myopening, myopendate);
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasList`;
    CREATE TEMPORARY TABLE `tmpTreasList` (
        `EntryID` INT UNSIGNED NOT NULL PRIMARY KEY, `MovementCents` BIGINT NULL, `BalanceCents` BIGINT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpTreasList` (`EntryID`, `MovementCents`, `BalanceCents`)
        SELECT x.`EntryID`, x.`Movement`, IF(myacc = 0, NULL, myopening + SUM(IF(x.`EntryDate` >= IFNULL(myopendate, '1000-01-01'), x.`Movement`, 0))
                                                                   OVER (ORDER BY x.`EntryDate`, x.`EntryID`))
        FROM (SELECT e.`EntryID`, e.`EntryDate`,
                     CAST(CASE WHEN myacc = 0 THEN 0 WHEN e.`AccountID` = myacc AND e.`Kind` = 'in' THEN e.`AmountCents`
                               WHEN e.`AccountID` = myacc THEN -e.`AmountCents` ELSE e.`AmountCents` END AS SIGNED) AS `Movement`
              FROM `TreasuryEntries` e
              WHERE e.`ClubID` = _ClubID AND (myacc = 0 OR e.`AccountID` = myacc OR e.`ToAccountID` = myacc)
                AND (_To IS NULL OR e.`EntryDate` <= _To)) x;

    SELECT 'entries' AS _set, e.`EntryID`, e.`AccountID`, e.`ToAccountID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, e.`Kind`, e.`AmountCents`, e.`Type`, tt.`NameHr` AS `TypeNameHr`, tt.`NameEn` AS `TypeNameEn`,
        e.`Status`, e.`Source`, e.`Description`, e.`PartnerName`, IF(e.`PartnerOibEnc` IS NULL, 0, 1) AS `HasOib`, e.`DocumentNo`, e.`MemberID`, m.`MemberNo`,
        TRIM(CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, ''))) AS `MemberName`, e.`PaymentID`, e.`TransactionID`, e.`CashDocKind`, e.`CashDocYear`,
        e.`CashDocNo`, e.`StornoOfEntryID`, e.`StornoByEntryID`, e.`StornoReason`, e.`CreatedByName`, e.`CreatedAt`,
        CAST((SELECT COUNT(*) FROM `TreasuryFiles` f WHERE f.`EntryID` = e.`EntryID`) AS UNSIGNED) AS `Files`,
        IF(EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` IN (e.`AccountID`, IFNULL(e.`ToAccountID`, 0)) AND mc.`Month` >= DATE_FORMAT(e.`EntryDate`, '%Y%m')), 1, 0) AS `Locked`,
        l.`MovementCents`, l.`BalanceCents`
        FROM `tmpTreasList` l
        INNER JOIN `TreasuryEntries` e ON e.`EntryID` = l.`EntryID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = e.`MemberID`
        LEFT JOIN `TreasuryTypes` tt ON tt.`Direction` = IF(e.`Kind` = 'in', 'in', 'out') AND tt.`Code` = e.`Type` AND e.`Type` <> ''
        WHERE (_From IS NULL OR e.`EntryDate` >= _From)
          AND (IFNULL(_Kind, '') = '' OR e.`Kind` = _Kind)
          AND (IFNULL(_Type, '') = '' OR e.`Type` = _Type)
          AND (IFNULL(_Status, '') = '' OR e.`Status` = _Status)
          AND (TRIM(IFNULL(_Search, '')) = '' OR e.`Description` LIKE mysearch OR e.`PartnerName` LIKE mysearch OR e.`DocumentNo` LIKE mysearch
               OR CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, '')) LIKE mysearch)
        ORDER BY e.`EntryDate`, e.`EntryID`
        LIMIT 3000;

    -- the balance before the period and at its end (one account): a temporary table is read once per statement
    IF myacc > 0 THEN
        SELECT CAST(IFNULL(SUM(IF(te.`EntryDate` >= IFNULL(myopendate, '1000-01-01') AND _From IS NOT NULL AND te.`EntryDate` < _From, t.`MovementCents`, 0)), 0) AS SIGNED),
               CAST(IFNULL(SUM(IF(te.`EntryDate` >= IFNULL(myopendate, '1000-01-01'), t.`MovementCents`, 0)), 0) AS SIGNED)
            INTO mybefore, myupto
            FROM `tmpTreasList` t INNER JOIN `TreasuryEntries` te ON te.`EntryID` = t.`EntryID`;
    END IF;
    SELECT 'totals' AS _set,
        CAST(COUNT(*) AS UNSIGNED) AS `Count`,
        CAST(IFNULL(SUM(IF(e.`Kind` = 'in', e.`AmountCents`, 0)), 0) AS SIGNED) AS `InCents`,
        CAST(IFNULL(SUM(IF(e.`Kind` = 'out', e.`AmountCents`, 0)), 0) AS SIGNED) AS `OutCents`,
        CAST(IFNULL(SUM(IF(e.`Kind` = 'transfer', e.`AmountCents`, 0)), 0) AS SIGNED) AS `TransferCents`,
        CAST(IFNULL(SUM(IF(e.`Kind` = 'transfer' AND e.`ToAccountID` = myacc, e.`AmountCents`, 0)), 0) AS SIGNED) AS `TransferInCents`,
        CAST(IFNULL(SUM(IF(e.`Kind` = 'transfer' AND e.`AccountID` = myacc, e.`AmountCents`, 0)), 0) AS SIGNED) AS `TransferOutCents`,
        CAST(IFNULL(SUM(e.`Status` = 'suggested'), 0) AS UNSIGNED) AS `Suggested`,
        IF(myacc = 0, NULL, CAST(myopening + mybefore AS SIGNED)) AS `OpeningCents`,
        IF(myacc = 0, NULL, CAST(myopening + myupto AS SIGNED)) AS `ClosingCents`
        FROM `tmpTreasList` l
        INNER JOIN `TreasuryEntries` e ON e.`EntryID` = l.`EntryID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = e.`MemberID`
        WHERE (_From IS NULL OR e.`EntryDate` >= _From)
          AND (IFNULL(_Kind, '') = '' OR e.`Kind` = _Kind)
          AND (IFNULL(_Type, '') = '' OR e.`Type` = _Type)
          AND (IFNULL(_Status, '') = '' OR e.`Status` = _Status)
          AND (TRIM(IFNULL(_Search, '')) = '' OR e.`Description` LIKE mysearch OR e.`PartnerName` LIKE mysearch OR e.`DocumentNo` LIKE mysearch
               OR CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, '')) LIKE mysearch);
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasList`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
