USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPaymentsList`;
DELIMITER $$
CREATE PROCEDURE `ClubPaymentsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Method VARCHAR(6),           -- '' | bank | cash
    IN _Status VARCHAR(8),           -- '' | active | undone
    IN _From   DATE,                 -- NULL = no lower bound
    IN _To     DATE,
    IN _Search VARCHAR(100)          -- a part of the member's name, the member number, the payer
)
MyProc:BEGIN
    -- THE CLUB'S PAYMENTS ("Uplate"; PLAN §4.5; task 14): THE TREASURER OR THE PRESIDENT. Bank and cash,
    -- newest first, each with its member, what it paid (the charges) and what is left as credit; a cash
    -- payment with its confirmation's number.
    -- Codes: 117001 | 117002.
    -- Sets: payments (at most 2000), totals { Payments, AmountCents, BankCents, CashCents }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysearch VARCHAR(100) DEFAULT TRIM(IFNULL(_Search, ''));
    DECLARE mylike VARCHAR(210) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylike = CONCAT('%', REPLACE(REPLACE(REPLACE(mysearch, '\\', '\\\\'), '%', '\\%'), '_', '\\_'), '%');
    DROP TEMPORARY TABLE IF EXISTS tmp_payment_ids;
    CREATE TEMPORARY TABLE tmp_payment_ids (`PaymentID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO tmp_payment_ids (`PaymentID`)
        SELECT p.`PaymentID` FROM `Payments` p LEFT JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        WHERE p.`ClubID` = _ClubID
          AND (IFNULL(_Method, '') = '' OR p.`Method` = _Method)
          AND (IFNULL(_Status, '') = '' OR p.`Status` = _Status)
          AND (_From IS NULL OR p.`PaidOn` >= _From) AND (_To IS NULL OR p.`PaidOn` <= _To)
          AND (mysearch = '' OR CONCAT(IFNULL(m.`Name`, ''), ' ', IFNULL(m.`Surname`, '')) LIKE mylike OR CONCAT(IFNULL(m.`Surname`, ''), ' ', IFNULL(m.`Name`, '')) LIKE mylike
               OR p.`PayerName` LIKE mylike OR CAST(m.`MemberNo` AS CHAR) COLLATE utf8mb4_unicode_ci = mysearch
               OR CONCAT(p.`ConfirmationNo`, '/', p.`ConfirmationYear`) COLLATE utf8mb4_unicode_ci = mysearch)
        ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC
        LIMIT 2000;
    SELECT 'payments' AS _set, p.`PaymentID`, p.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, p.`Method`, p.`AmountCents`, p.`PaidOn`, p.`PayerName`, p.`Note`,
        p.`TakenByName`, p.`Status`, p.`UndoneAt`, p.`UndoneByName`, p.`UndoReason`, p.`ConfirmationNo`, p.`ConfirmationYear`, p.`ConfirmationMailedAt`,
        p.`ConfirmationMails`, p.`TransactionID`, t.`StatementID`, p.`CreatedByName`, p.`CreatedAt`,
        CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`,
        IFNULL((SELECT GROUP_CONCAT(CONCAT(IF(ch.`Kind` = 'opening', '#opening', ch.`PlanName`), ' ', ch.`Period`) ORDER BY ch.`DueDate` SEPARATOR ', ')
                FROM `PaymentAllocations` a INNER JOIN `Charges` ch ON ch.`ChargeID` = a.`ChargeID`
                WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = p.`Status`), '') AS `Paid`
        FROM tmp_payment_ids x INNER JOIN `Payments` p ON p.`PaymentID` = x.`PaymentID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        LEFT JOIN `BankTransactions` t ON t.`TransactionID` = p.`TransactionID`
        ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC;
    SELECT 'totals' AS _set, COUNT(*) AS `Payments`,
        CAST(IFNULL(SUM(IF(p.`Status` = 'active', p.`AmountCents`, 0)), 0) AS UNSIGNED) AS `AmountCents`,
        CAST(IFNULL(SUM(IF(p.`Status` = 'active' AND p.`Method` = 'bank', p.`AmountCents`, 0)), 0) AS UNSIGNED) AS `BankCents`,
        CAST(IFNULL(SUM(IF(p.`Status` = 'active' AND p.`Method` = 'cash', p.`AmountCents`, 0)), 0) AS UNSIGNED) AS `CashCents`
        FROM tmp_payment_ids x INNER JOIN `Payments` p ON p.`PaymentID` = x.`PaymentID`;
    DROP TEMPORARY TABLE IF EXISTS tmp_payment_ids;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
