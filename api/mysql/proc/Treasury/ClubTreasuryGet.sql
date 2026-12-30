USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- BLAGAJNA'S HEAD (PLAN §4.14 steps 1, 5; §3.1 step 2; task 22): THE TREASURER AND THE PRESIDENT (TreasuryAccess). The
    -- accounts with their opening, TODAY'S BALANCE, the last closed month and the cash box's days below zero; the types; what
    -- waits (suggested expenses, hand transfers without their bank line, incoming lines not decided yet); the closed months;
    -- the tax profile's switches (ClubTaxSwitchesGet: FiscalNotice = every money screen carries the notice).
    -- Codes: 117001 | 117002 | 117401.
    -- Sets: club, accounts, types, counts, closings.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myplain, mybooks, myfiscal TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycash, mywrite, mynegdays INT UNSIGNED DEFAULT 0;
    DECLARE myfirstneg VARCHAR(10) DEFAULT NULL;
    DECLARE mylowest BIGINT DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `TreasuryAccess`(_UserID, _ClubID, 0, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(_ClubID);
    CALL `ClubTaxSwitchesGet`(_ClubID, myplain, mybooks, myfiscal);
    CALL `ClubFeatureWriteCheck`(_ClubID, 'treasury', mycode);
    SET mywrite = IF(mycode = 0, 1, 0);
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'cash' LIMIT 1), 0);

    SELECT 'club' AS _set, c.`ClubID`, c.`Status`, c.`ShortName`, c.`LegalName`, myplain AS `PlainCase`, mybooks AS `OffersBooks`, myfiscal AS `FiscalNotice`,
        mywrite AS `CanWrite`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`, DATE_FORMAT(DATE_SUB(mytoday, INTERVAL 1 MONTH), '%Y%m') AS `LastEndedMonth`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;

    -- the cash box's days below zero (a temporary table is read once per statement: into locals first)
    CALL `TreasuryCashDaysFill`(mycash);
    SELECT CAST(COUNT(*) AS UNSIGNED), DATE_FORMAT(MIN(d.`Day`), '%Y-%m-%d'), MIN(d.`BalanceCents`) INTO mynegdays, myfirstneg, mylowest
        FROM `tmpTreasDays` d WHERE d.`BalanceCents` < 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasDays`;
    SELECT 'accounts' AS _set, a.`AccountID`, a.`Kind`, a.`BankAccountID`, b.`Iban`, b.`BankName`, IFNULL(b.`Active`, 1) AS `Active`, IFNULL(b.`IsDefault`, 0) AS `IsDefault`,
        CAST(IF(a.`Kind` = 'cash', IFNULL(a.`OpeningCents`, 0), IFNULL(b.`OpeningBalance`, 0)) AS SIGNED) AS `OpeningCents`,
        DATE_FORMAT(IF(a.`Kind` = 'cash', a.`OpeningDate`, b.`OpeningDate`), '%Y-%m-%d') AS `OpeningDate`,
        CAST(IF(a.`Kind` = 'cash', IFNULL(a.`OpeningCents`, 0), IFNULL(b.`OpeningBalance`, 0)) + IFNULL((
            SELECT SUM(CASE WHEN e.`AccountID` = a.`AccountID` AND e.`Kind` = 'in' THEN e.`AmountCents` WHEN e.`AccountID` = a.`AccountID` THEN -e.`AmountCents` ELSE e.`AmountCents` END)
            FROM `TreasuryEntries` e
            WHERE (e.`AccountID` = a.`AccountID` OR e.`ToAccountID` = a.`AccountID`) AND e.`EntryDate` <= mytoday
              AND e.`EntryDate` >= IFNULL(IF(a.`Kind` = 'cash', a.`OpeningDate`, b.`OpeningDate`), '1000-01-01')), 0) AS SIGNED) AS `BalanceCents`,
        (SELECT MAX(mc.`Month`) FROM `MonthClosings` mc WHERE mc.`AccountID` = a.`AccountID`) AS `LastClosedMonth`,
        CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`AccountID` = a.`AccountID` OR e.`ToAccountID` = a.`AccountID`) AS UNSIGNED) AS `Entries`,
        CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`AccountID` = a.`AccountID` AND e.`Status` = 'suggested') AS UNSIGNED) AS `Suggested`,
        CAST(IF(a.`AccountID` = mycash, mynegdays, 0) AS UNSIGNED) AS `NegativeDays`,
        IF(a.`AccountID` = mycash, myfirstneg, NULL) AS `FirstNegativeDay`,
        IF(a.`AccountID` = mycash, mylowest, NULL) AS `LowestCents`
        FROM `TreasuryAccounts` a LEFT JOIN `ClubBankAccounts` b ON b.`BankAccountID` = a.`BankAccountID`
        WHERE a.`ClubID` = _ClubID
        ORDER BY a.`Kind` = 'bank', IFNULL(b.`IsDefault`, 0) DESC, a.`AccountID`;

    SELECT 'types' AS _set, t.`Direction`, t.`Code`, t.`NameHr`, t.`NameEn`, t.`Source`, t.`Sort`, t.`Active`
        FROM `TreasuryTypes` t ORDER BY t.`Direction`, t.`Sort`, t.`Code`;

    SELECT 'counts' AS _set,
        CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`ClubID` = _ClubID AND e.`Status` = 'suggested') AS UNSIGNED) AS `Suggested`,
        CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`ClubID` = _ClubID AND e.`Kind` = 'transfer' AND e.`Source` = 'hand' AND e.`TransactionID` IS NULL
               AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL) AS UNSIGNED) AS `TransfersOpen`,
        CAST((SELECT COUNT(*) FROM `BankTransactions` t WHERE t.`ClubID` = _ClubID AND t.`Direction` = 'in' AND t.`Status` IN ('suggested', 'unmatched')) AS UNSIGNED) AS `LinesWaiting`,
        CAST((SELECT COUNT(*) FROM `BankTransactions` t WHERE t.`ClubID` = _ClubID AND t.`Status` = 'ignored') AS UNSIGNED) AS `LinesIgnored`,
        CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`ClubID` = _ClubID) AS UNSIGNED) AS `Entries`;

    SELECT 'closings' AS _set, mc.`AccountID`, mc.`Month`, mc.`BalanceCents`, mc.`ClosedByName`, mc.`ClosedAt`
        FROM `MonthClosings` mc WHERE mc.`ClubID` = _ClubID ORDER BY mc.`Month` DESC, mc.`AccountID` LIMIT 120;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
