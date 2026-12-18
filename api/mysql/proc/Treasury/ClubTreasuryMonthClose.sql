USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryMonthClose`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryMonthClose`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _AccountID INT UNSIGNED,      -- 0 = every account of the club
    IN _Month     CHAR(6),           -- 'YYYYMM', a month that has ENDED
    IN _Apply     TINYINT UNSIGNED   -- 0 = the check only (writes nothing); 1 = close
)
MyProc:BEGIN
    -- CLOSING A MONTH (PLAN §4.14 step 5, §6 `MonthClosing`; task 22): THE TREASURER OR THE PRESIDENT. Per account: every open
    -- month from the first one (after the last closed month; else the month of the opening or of the first entry) UP TO _Month
    -- is closed, one MonthClosings row each with its closing balance. After it THOSE MONTHS CHANGE ONLY BY STORNO.
    --   Refused: a month that has not ended (117933); one account already closed through it (117935; with every account: the
    --   ones already closed are skipped, 117935 when that is all of them); A SUGGESTED (UNTYPED) EXPENSE in those months (117934:
    --   type it first) -- Blocked 1 in the check.
    --   Warned (never refused): the cash box BELOW ZERO on a day (NegativeDays: "the app warns"), a bank account WITHOUT A
    --   STATEMENT reaching the month's end (StatementMissing), a hand-typed transfer still WITHOUT ITS BANK LINE (TransfersOpen).
    -- _Apply 0 answers the same sets and writes nothing. Audited by the controller (treasury.month-close).
    -- Codes: 117001 | 117002 | 117401 | 117003 | 117004 | 117922 | 117933 | 117934 | 117935 | 117949.
    -- Sets: accounts { AccountID, Kind, Iban, LastClosedMonth, FromMonth, ToMonth, Already, Suggested, NegativeDays, StatementMissing,
    --       TransfersOpen, BalanceCents }, result { Month, Applied, Blocked, Closed (rows written) }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myend DATE DEFAULT NULL;
    DECLARE mycash INT UNSIGNED DEFAULT 0;
    DECLARE myrows, myblocked, myopen INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubTreasuryMonthClose: ', IFNULL(@myerr, '')), 100));
        SELECT 117949 AS exit_code;
    END;
    CALL `TreasuryAccess`(_UserID, _ClubID, IF(IFNULL(_Apply, 0) = 1, 1, 0), mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Month, '') NOT REGEXP '^[0-9]{4}(0[1-9]|1[0-2])$' OR _Month >= DATE_FORMAT(mytoday, '%Y%m') THEN
        SELECT 117933 AS exit_code; LEAVE MyProc;
    END IF;
    SET myend = LAST_DAY(STR_TO_DATE(CONCAT(_Month, '01'), '%Y%m%d'));
    CALL `TreasuryAccountsEnsure`(_ClubID);
    IF IFNULL(_AccountID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`AccountID` = _AccountID AND a.`ClubID` = _ClubID) THEN
        SELECT 117922 AS exit_code; LEAVE MyProc;
    END IF;
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'cash' LIMIT 1), 0);

    DROP TEMPORARY TABLE IF EXISTS `tmpTreasClose`;
    CREATE TEMPORARY TABLE `tmpTreasClose` (
        `AccountID` INT UNSIGNED NOT NULL PRIMARY KEY, `Kind` VARCHAR(4) NOT NULL, `Iban` VARCHAR(34) NULL, `LastClosedMonth` CHAR(6) NULL,
        `FromMonth` CHAR(6) NOT NULL, `Already` TINYINT UNSIGNED NOT NULL DEFAULT 0, `Suggested` INT UNSIGNED NOT NULL DEFAULT 0,
        `NegativeDays` INT UNSIGNED NOT NULL DEFAULT 0, `StatementMissing` TINYINT UNSIGNED NOT NULL DEFAULT 0, `TransfersOpen` INT UNSIGNED NOT NULL DEFAULT 0,
        `BalanceCents` BIGINT NOT NULL DEFAULT 0) ENGINE=MEMORY;
    INSERT INTO `tmpTreasClose` (`AccountID`, `Kind`, `Iban`, `LastClosedMonth`, `FromMonth`, `Already`, `Suggested`, `StatementMissing`, `TransfersOpen`, `BalanceCents`)
        SELECT x.`AccountID`, x.`Kind`, x.`Iban`, x.`LastClosed`,
            IF(x.`LastClosed` IS NOT NULL, DATE_FORMAT(DATE_ADD(STR_TO_DATE(CONCAT(x.`LastClosed`, '01'), '%Y%m%d'), INTERVAL 1 MONTH), '%Y%m'),
               LEAST(_Month, IFNULL(DATE_FORMAT(x.`OpenDay`, '%Y%m'), _Month), IFNULL(DATE_FORMAT(x.`FirstDay`, '%Y%m'), _Month))),
            IF(x.`LastClosed` IS NOT NULL AND x.`LastClosed` >= _Month, 1, 0),
            x.`Suggested`, x.`StatementMissing`, x.`TransfersOpen`,
            CAST(x.`Opening` + IFNULL((SELECT SUM(CASE WHEN e.`AccountID` = x.`AccountID` AND e.`Kind` = 'in' THEN e.`AmountCents`
                                                       WHEN e.`AccountID` = x.`AccountID` THEN -e.`AmountCents` ELSE e.`AmountCents` END)
                                       FROM `TreasuryEntries` e
                                       WHERE (e.`AccountID` = x.`AccountID` OR e.`ToAccountID` = x.`AccountID`) AND e.`EntryDate` <= myend
                                         AND e.`EntryDate` >= IFNULL(x.`OpenDay`, '1000-01-01')), 0) AS SIGNED)
        FROM (SELECT a.`AccountID`, a.`Kind`, b.`Iban`,
                     (SELECT MAX(mc.`Month`) FROM `MonthClosings` mc WHERE mc.`AccountID` = a.`AccountID`) AS `LastClosed`,
                     IF(a.`Kind` = 'cash', a.`OpeningDate`, b.`OpeningDate`) AS `OpenDay`,
                     CAST(IF(a.`Kind` = 'cash', IFNULL(a.`OpeningCents`, 0), IFNULL(b.`OpeningBalance`, 0)) AS SIGNED) AS `Opening`,
                     (SELECT MIN(e.`EntryDate`) FROM `TreasuryEntries` e WHERE e.`AccountID` = a.`AccountID` OR e.`ToAccountID` = a.`AccountID`) AS `FirstDay`,
                     CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`AccountID` = a.`AccountID` AND e.`Status` = 'suggested' AND e.`EntryDate` <= myend) AS UNSIGNED) AS `Suggested`,
                     IF(a.`Kind` = 'bank'
                        AND NOT EXISTS (SELECT 1 FROM `BankStatements` s WHERE s.`BankAccountID` = a.`BankAccountID` AND s.`ToDate` >= myend)
                        AND NOT EXISTS (SELECT 1 FROM `BankTransactions` t WHERE t.`BankAccountID` = a.`BankAccountID` AND t.`BookingDate` > myend), 1, 0) AS `StatementMissing`,
                     CAST((SELECT COUNT(*) FROM `TreasuryEntries` e WHERE (e.`AccountID` = a.`AccountID` OR e.`ToAccountID` = a.`AccountID`) AND e.`Kind` = 'transfer'
                           AND e.`Source` = 'hand' AND e.`TransactionID` IS NULL AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL
                           AND e.`EntryDate` <= myend) AS UNSIGNED) AS `TransfersOpen`
              FROM `TreasuryAccounts` a LEFT JOIN `ClubBankAccounts` b ON b.`BankAccountID` = a.`BankAccountID`
              WHERE a.`ClubID` = _ClubID AND (IFNULL(_AccountID, 0) = 0 OR a.`AccountID` = _AccountID)) x;
    -- the cash box's days below zero, up to the month's end
    CALL `TreasuryCashDaysFill`(mycash);
    UPDATE `tmpTreasClose` c SET c.`NegativeDays` = (SELECT COUNT(*) FROM `tmpTreasDays` d WHERE d.`BalanceCents` < 0 AND d.`Day` <= myend)
        WHERE c.`AccountID` = mycash;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasDays`;

    SELECT CAST(IFNULL(SUM(c.`Already` = 0 AND c.`Suggested` > 0), 0) AS UNSIGNED), CAST(IFNULL(SUM(c.`Already` = 0), 0) AS UNSIGNED) INTO myblocked, myopen
        FROM `tmpTreasClose` c;
    IF IFNULL(_AccountID, 0) > 0 AND myopen = 0 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpTreasClose`;
        SELECT 117935 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 1 THEN
        IF myblocked > 0 THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpTreasClose`;
            SELECT 117934 AS exit_code; LEAVE MyProc;
        END IF;
        IF myopen = 0 THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpTreasClose`;
            SELECT 117935 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
        START TRANSACTION;
        INSERT INTO `MonthClosings` (`AccountID`, `Month`, `ClubID`, `BalanceCents`, `ClosedByUserID`, `ClosedByName`)
            WITH RECURSIVE mm (`AccountID`, `M`) AS (
                SELECT c.`AccountID`, CAST(c.`FromMonth` AS CHAR(6)) COLLATE utf8mb4_unicode_ci FROM `tmpTreasClose` c WHERE c.`Already` = 0
                UNION ALL
                SELECT mm.`AccountID`, CAST(DATE_FORMAT(DATE_ADD(STR_TO_DATE(CONCAT(mm.`M`, '01'), '%Y%m%d'), INTERVAL 1 MONTH), '%Y%m') AS CHAR(6)) COLLATE utf8mb4_unicode_ci
                FROM mm WHERE mm.`M` < _Month COLLATE utf8mb4_unicode_ci)
            SELECT mm.`AccountID`, mm.`M`, _ClubID,
                CAST(IF(ta.`Kind` = 'cash', IFNULL(ta.`OpeningCents`, 0), IFNULL(b.`OpeningBalance`, 0)) + IFNULL((
                    SELECT SUM(CASE WHEN e.`AccountID` = ta.`AccountID` AND e.`Kind` = 'in' THEN e.`AmountCents` WHEN e.`AccountID` = ta.`AccountID` THEN -e.`AmountCents`
                                    ELSE e.`AmountCents` END)
                    FROM `TreasuryEntries` e
                    WHERE (e.`AccountID` = ta.`AccountID` OR e.`ToAccountID` = ta.`AccountID`)
                      AND e.`EntryDate` <= LAST_DAY(STR_TO_DATE(CONCAT(mm.`M`, '01'), '%Y%m%d'))
                      AND e.`EntryDate` >= IFNULL(IF(ta.`Kind` = 'cash', ta.`OpeningDate`, b.`OpeningDate`), '1000-01-01')), 0) AS SIGNED),
                _UserID, IFNULL(mybyname, '')
            FROM mm INNER JOIN `TreasuryAccounts` ta ON ta.`AccountID` = mm.`AccountID`
            LEFT JOIN `ClubBankAccounts` b ON b.`BankAccountID` = ta.`BankAccountID`;
        SET myrows = ROW_COUNT();
        COMMIT;
    END IF;
    SELECT 'accounts' AS _set, c.`AccountID`, c.`Kind`, c.`Iban`, c.`LastClosedMonth`, c.`FromMonth`, _Month AS `ToMonth`, c.`Already`, c.`Suggested`, c.`NegativeDays`,
        c.`StatementMissing`, c.`TransfersOpen`, c.`BalanceCents`
        FROM `tmpTreasClose` c ORDER BY c.`Kind` = 'bank', c.`AccountID`;
    SELECT 'result' AS _set, _Month AS `Month`, IF(IFNULL(_Apply, 0) = 1, 1, 0) AS `Applied`, IF(myblocked > 0, 1, 0) AS `Blocked`, myrows AS `Closed`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasClose`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
