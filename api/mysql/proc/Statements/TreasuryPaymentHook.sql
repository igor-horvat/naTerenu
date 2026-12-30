USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryPaymentHook`;
DELIMITER $$
CREATE PROCEDURE `TreasuryPaymentHook`(
    IN _PaymentID INT UNSIGNED,
    IN _Event     VARCHAR(10)        -- made | undone
)
MyProc:BEGIN
    -- THE TREASURY'S HOOK (PLAN §4.5 steps 3 and 5, §4.14 step 3; task 14 left it, TASK 22 FILLED IT): called INSIDE THE
    -- TRANSACTION that makes or undoes a payment (PaymentMake, ClubPaymentUndo; and once by TreasuryBackfill for what task 14
    -- recorded before).
    --   'made'    THE PAYMENT'S ENTRIES, one per INCOME TYPE of what it paid: its active allocations by the charge's IncomeType
    --             (the fee plan's, copied when the charge was issued; an opening debt's own), and THE REST -- the member's
    --             credit -- with the largest part, else the type of the member's last fee, else membership (twin:
    --             treasuryRules.ts paymentEntryParts). Each entry (TreasuryEntryInsert): Kind in, the payment's day, the
    --             member, the payer as the partner; A CASH PAYMENT on the cash box (its UPLATNICA number), A BANK PAYMENT on its
    --             line's account. Payments.TreasuryEntryID and the line's TreasuryEntryID = the first. Nothing twice: a payment
    --             that has its entries already, or is not active, is left alone.
    --   'undone'  every entry of the payment is STORNO'D (TreasuryEntryStornoDo: dated today, by who undid it, with the reason);
    --             the line's TreasuryEntryID is cleared (ClubPaymentUndo put the line back to unmatched).
    -- Internal; selects nothing.
    DECLARE myclub, mymember, myline, mybankacc, myacc, myentry, myfirst, mystorno, myby INT UNSIGNED DEFAULT 0;
    DECLARE mymethod VARCHAR(6) DEFAULT '';
    DECLARE mystatus VARCHAR(8) DEFAULT '';
    DECLARE myamount, mysum, myrest, mycents BIGINT DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE mypayer VARCHAR(140) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myreason VARCHAR(300) DEFAULT '';
    DECLARE mytype, myresttype VARCHAR(20) DEFAULT '';
    DECLARE mydesc VARCHAR(300) DEFAULT '';
    DECLARE mymembername VARCHAR(140) DEFAULT '';
    DECLARE myhas INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myparts CURSOR FOR SELECT p.`Type`, p.`Cents`, p.`Descr` FROM `tmpTreasParts` p ORDER BY p.`Cents` DESC, p.`Type`;
    DECLARE mystornos CURSOR FOR
        SELECT e.`EntryID` FROM `TreasuryEntries` e
        WHERE e.`PaymentID` = _PaymentID AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL ORDER BY e.`EntryID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SELECT p.`ClubID`, IFNULL(p.`MemberID`, 0), IFNULL(p.`TransactionID`, 0), p.`Method`, p.`Status`, p.`AmountCents`, p.`PaidOn`, p.`PayerName`,
           IFNULL(p.`TreasuryEntryID`, 0)
        INTO myclub, mymember, myline, mymethod, mystatus, myamount, myday, mypayer, myentry
        FROM `Payments` p WHERE p.`PaymentID` = _PaymentID LIMIT 1;
    SET mydone = 0;
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(myclub);

    IF _Event = 'undone' THEN
        SELECT IFNULL(p.`UndoneByUserID`, 0), p.`UndoneByName`, p.`UndoReason` INTO myby, mybyname, myreason FROM `Payments` p WHERE p.`PaymentID` = _PaymentID;
        SET mydone = 0;
        OPEN mystornos;
        sloop: LOOP
            FETCH mystornos INTO myentry;
            IF mydone = 1 THEN
                LEAVE sloop;
            END IF;
            CALL `TreasuryEntryStornoDo`(myentry, NULLIF(myby, 0), mybyname, myreason, mystorno);
            SET mydone = 0;
        END LOOP;
        CLOSE mystornos;
        IF myline > 0 THEN
            UPDATE `BankTransactions` SET `TreasuryEntryID` = NULL WHERE `TransactionID` = myline;
        END IF;
        LEAVE MyProc;
    END IF;

    -- 'made': only once, only for an active payment
    IF _Event <> 'made' OR mystatus <> 'active' OR myentry > 0
            OR EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE e.`PaymentID` = _PaymentID)
            OR EXISTS (SELECT 1 FROM `Payments` g WHERE g.`PaymentID` = _PaymentID AND g.`GroupID` IS NOT NULL) THEN   -- task 77: TreasuryGroupHook's
        LEAVE MyProc;
    END IF;
    IF mymethod = 'cash' THEN
        SET myacc = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
    ELSE
        SET mybankacc = IFNULL((SELECT t.`BankAccountID` FROM `BankTransactions` t WHERE t.`TransactionID` = myline LIMIT 1), 0);
        SET myacc = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`BankAccountID` = mybankacc LIMIT 1), 0);
    END IF;
    IF myacc = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT p.`CreatedByUserID`, p.`CreatedByName` INTO myby, mybyname FROM `Payments` p WHERE p.`PaymentID` = _PaymentID;
    SET mydone = 0;
    SET mymembername = IFNULL((SELECT LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 140) FROM `ClubMembers` m WHERE m.`MemberID` = mymember), '');

    -- the parts: what the payment paid, by the charges' income type
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasParts`;
    CREATE TEMPORARY TABLE `tmpTreasParts` (`Type` VARCHAR(20) NOT NULL PRIMARY KEY, `Cents` BIGINT NOT NULL, `Descr` VARCHAR(300) NOT NULL DEFAULT '') ENGINE=MEMORY;
    INSERT INTO `tmpTreasParts` (`Type`, `Cents`, `Descr`)
        SELECT ch.`IncomeType`, SUM(a.`AmountCents`),
               LEFT(GROUP_CONCAT(DISTINCT IF(ch.`Kind` = 'opening', 'Početno stanje', CONCAT(ch.`PlanName`, ' ', SUBSTRING(ch.`Period`, 5, 2), '/', LEFT(ch.`Period`, 4)))
                                 ORDER BY ch.`Period`, ch.`PlanNo` SEPARATOR ', '), 300)
        FROM `PaymentAllocations` a INNER JOIN `Charges` ch ON ch.`ChargeID` = a.`ChargeID`
        WHERE a.`PaymentID` = _PaymentID AND a.`Status` = 'active'
        GROUP BY ch.`IncomeType`;
    SET mysum = IFNULL((SELECT SUM(p.`Cents`) FROM `tmpTreasParts` p), 0);
    SET myrest = CAST(myamount AS SIGNED) - mysum;
    IF myrest > 0 THEN
        SET myresttype = IFNULL((SELECT p.`Type` FROM `tmpTreasParts` p ORDER BY p.`Cents` DESC, p.`Type` LIMIT 1), '');
        IF myresttype = '' THEN
            SET myresttype = IFNULL((SELECT ch.`IncomeType` FROM `Charges` ch WHERE ch.`MemberID` = mymember AND ch.`Kind` = 'fee'
                                     ORDER BY ch.`EntryDate` DESC, ch.`ChargeID` DESC LIMIT 1), 'membership');
        END IF;
        SET mydone = 0;
        INSERT INTO `tmpTreasParts` (`Type`, `Cents`, `Descr`) VALUES (myresttype, myrest, 'preplata')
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
            LEFT(CONCAT(mymembername, IF(mydesc = '', '', CONCAT(': ', mydesc))), 300), mypayer, NULL, NULL, '', NULLIF(mymember, 0), _PaymentID,
            NULLIF(myline, 0), NULL, NULLIF(myby, 0), IFNULL(mybyname, ''), myentry);
        IF myfirst = 0 THEN
            SET myfirst = myentry;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE myparts;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasParts`;
    IF myfirst > 0 THEN
        UPDATE `Payments` SET `TreasuryEntryID` = myfirst WHERE `PaymentID` = _PaymentID;
        IF myline > 0 THEN
            UPDATE `BankTransactions` SET `TreasuryEntryID` = myfirst WHERE `TransactionID` = myline;
        END IF;
    END IF;
END $$

DELIMITER ;
