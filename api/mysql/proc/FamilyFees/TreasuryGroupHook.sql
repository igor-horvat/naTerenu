USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryGroupHook`;
DELIMITER $$
CREATE PROCEDURE `TreasuryGroupHook`(
    IN _GroupID INT UNSIGNED
)
MyProc:BEGIN
    -- THE TREASURY'S ENTRIES OF A GROUP'S PAYMENT (task 77; internal, as TreasuryPaymentHook 'made' for one payment): ONE ENTRY
    -- PER INCOME TYPE of what the group paid (the rest, a credit, with the largest part's type), on the cash box (one uplatnica
    -- for the family) or on the line's bank account; the members' names in the description, no member on the entry (it is the
    -- family's). Each entry carries THE GROUP'S FIRST PAYMENT, so Blagajna refuses its storno (117930: undo the payment) and
    -- undoing the group stornos it (TreasuryPaymentHook 'undone' of that payment).
    DECLARE myclub, myline, mybankacc, myacc, myentry, myfirst, myanchor, myby INT UNSIGNED DEFAULT 0;
    DECLARE mymethod VARCHAR(6) DEFAULT '';
    DECLARE myamount, mysum, myrest, mycents BIGINT DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE mypayer VARCHAR(140) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytype, myresttype VARCHAR(20) DEFAULT '';
    DECLARE mydesc VARCHAR(300) DEFAULT '';
    DECLARE mynames VARCHAR(300) DEFAULT '';
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myparts CURSOR FOR SELECT p.`Type`, p.`Cents`, p.`Descr` FROM `tmpTreasGroupParts` p ORDER BY p.`Cents` DESC, p.`Type`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SELECT g.`ClubID`, IFNULL(g.`TransactionID`, 0), g.`Method`, g.`AmountCents`, g.`PaidOn`, g.`PayerName`, IFNULL(g.`CreatedByUserID`, 0), g.`CreatedByName`
        INTO myclub, myline, mymethod, myamount, myday, mypayer, myby, mybyname
        FROM `PaymentGroups` g WHERE g.`GroupID` = _GroupID AND g.`Status` = 'active' AND g.`TreasuryEntryID` IS NULL LIMIT 1;
    SET mydone = 0;
    SET myanchor = IFNULL((SELECT MIN(p.`PaymentID`) FROM `Payments` p WHERE p.`GroupID` = _GroupID AND p.`Status` = 'active'), 0);
    IF IFNULL(myclub, 0) = 0 OR myanchor = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(myclub);
    IF mymethod = 'cash' THEN
        SET myacc = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
    ELSE
        SET mybankacc = IFNULL((SELECT t.`BankAccountID` FROM `BankTransactions` t WHERE t.`TransactionID` = myline LIMIT 1), 0);
        SET myacc = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`BankAccountID` = mybankacc LIMIT 1), 0);
    END IF;
    SET mydone = 0;
    IF myacc = 0 THEN
        LEAVE MyProc;
    END IF;
    SET mynames = IFNULL((SELECT LEFT(GROUP_CONCAT(DISTINCT CONCAT(m.`Name`, ' ', LEFT(m.`Surname`, 1), '.') ORDER BY m.`Name` SEPARATOR ', '), 300)
                          FROM `Payments` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
                          WHERE p.`GroupID` = _GroupID AND p.`Status` = 'active'), '');
    SET mydone = 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasGroupParts`;
    CREATE TEMPORARY TABLE `tmpTreasGroupParts` (`Type` VARCHAR(20) NOT NULL PRIMARY KEY, `Cents` BIGINT NOT NULL, `Descr` VARCHAR(300) NOT NULL DEFAULT '') ENGINE=MEMORY;
    INSERT INTO `tmpTreasGroupParts` (`Type`, `Cents`, `Descr`)
        SELECT ch.`IncomeType`, SUM(a.`AmountCents`),
               LEFT(GROUP_CONCAT(DISTINCT IF(ch.`Kind` = 'opening', 'Početno stanje', CONCAT(ch.`PlanName`, ' ', SUBSTRING(ch.`Period`, 5, 2), '/', LEFT(ch.`Period`, 4)))
                                 ORDER BY ch.`Period`, ch.`PlanNo` SEPARATOR ', '), 300)
        FROM `Payments` p
        INNER JOIN `PaymentAllocations` a ON a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'
        INNER JOIN `Charges` ch ON ch.`ChargeID` = a.`ChargeID`
        WHERE p.`GroupID` = _GroupID AND p.`Status` = 'active'
        GROUP BY ch.`IncomeType`;
    SET mydone = 0;
    SET mysum = IFNULL((SELECT SUM(p.`Cents`) FROM `tmpTreasGroupParts` p), 0);
    SET myrest = CAST(myamount AS SIGNED) - mysum;
    IF myrest > 0 THEN
        SET myresttype = IFNULL((SELECT p.`Type` FROM `tmpTreasGroupParts` p ORDER BY p.`Cents` DESC, p.`Type` LIMIT 1), 'membership');
        SET mydone = 0;
        INSERT INTO `tmpTreasGroupParts` (`Type`, `Cents`, `Descr`) VALUES (myresttype, myrest, 'preplata')
            ON DUPLICATE KEY UPDATE `Cents` = `Cents` + myrest, `Descr` = LEFT(CONCAT(`Descr`, ' + preplata'), 300);
    END IF;
    SET mydone = 0;
    OPEN myparts;
    ploop: LOOP
        FETCH myparts INTO mytype, mycents, mydesc;
        IF mydone = 1 THEN
            LEAVE ploop;
        END IF;
        CALL `TreasuryEntryInsert`(myclub, myacc, NULL, myday, 'in', mycents, mytype, 'booked', 'payment',
            LEFT(CONCAT(mynames, IF(mydesc = '', '', CONCAT(': ', mydesc))), 300), mypayer, NULL, NULL, '', NULL, myanchor,
            NULLIF(myline, 0), NULL, NULLIF(myby, 0), IFNULL(mybyname, ''), myentry);
        IF myfirst = 0 THEN
            SET myfirst = myentry;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE myparts;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasGroupParts`;
    IF myfirst > 0 THEN
        UPDATE `PaymentGroups` SET `TreasuryEntryID` = myfirst WHERE `GroupID` = _GroupID;
        UPDATE `Payments` SET `TreasuryEntryID` = myfirst WHERE `PaymentID` = myanchor;
        IF myline > 0 THEN
            UPDATE `BankTransactions` SET `TreasuryEntryID` = myfirst WHERE `TransactionID` = myline;
        END IF;
    END IF;
END $$

DELIMITER ;
