USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryBackfill`;
DELIMITER $$
CREATE PROCEDURE `TreasuryBackfill`(
    IN _ClubID INT UNSIGNED           -- 0 = every club
)
MyProc:BEGIN
    -- ONCE OVER WHAT TASK 14 RECORDED BEFORE THE TREASURY EXISTED (task 22: "run this once over what task 14 already imported";
    -- the transform ver16_to_ver17.sql and bin/seedDemo.sh call it). Idempotent -- it touches only what has no entry yet:
    --   every ACTIVE payment without its entries -> TreasuryPaymentHook 'made' (in the order they were paid, so the cash box's
    --   uplatnica numbers follow the days); an undone one needs none (made and undone before = nothing moved);
    --   every line "NOT A FEE" and every OUTGOING line without its entry -> TreasuryLineEntryMake (an income / a suggested expense).
    -- One transaction per club. Internal: no caller (an operator's step); selects one row per club.
    DECLARE myclub, myid, myentry INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mypays, mylines INT UNSIGNED DEFAULT 0;
    DECLARE myclubs CURSOR FOR
        SELECT c.`ClubID` FROM `Clubs` c WHERE (IFNULL(_ClubID, 0) = 0 OR c.`ClubID` = _ClubID)
          AND (EXISTS (SELECT 1 FROM `Payments` p WHERE p.`ClubID` = c.`ClubID`) OR EXISTS (SELECT 1 FROM `BankTransactions` t WHERE t.`ClubID` = c.`ClubID`)
               OR EXISTS (SELECT 1 FROM `ClubBankAccounts` b WHERE b.`ClubID` = c.`ClubID`))
        ORDER BY c.`ClubID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasBackfill`;
    CREATE TEMPORARY TABLE `tmpTreasBackfill` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY, `Payments` INT UNSIGNED NOT NULL, `Lines` INT UNSIGNED NOT NULL) ENGINE=MEMORY;
    OPEN myclubs;
    cloop: LOOP
        FETCH myclubs INTO myclub;
        IF mydone = 1 THEN
            LEAVE cloop;
        END IF;
        SET mypays = 0, mylines = 0;
        START TRANSACTION;
        CALL `TreasuryAccountsEnsure`(myclub);
        -- the payments, in the order they were paid
        payloop: LOOP
            SET mydone = 0, myid = 0;
            SELECT p.`PaymentID` INTO myid FROM `Payments` p
                WHERE p.`ClubID` = myclub AND p.`Status` = 'active' AND p.`TreasuryEntryID` IS NULL
                  AND NOT EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE e.`PaymentID` = p.`PaymentID`)
                  AND (p.`Method` = 'cash' OR p.`TransactionID` IS NOT NULL)
                ORDER BY p.`PaidOn`, p.`PaymentID` LIMIT 1;
            IF IFNULL(myid, 0) = 0 THEN
                LEAVE payloop;
            END IF;
            CALL `TreasuryPaymentHook`(myid, 'made');
            IF NOT EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE e.`PaymentID` = myid) THEN
                LEAVE payloop;                            -- a payment the hook cannot place (no account): never loop on it
            END IF;
            SET mypays = mypays + 1;
        END LOOP;
        -- the lines "not a fee" and the outgoing ones, in the bank's order
        lineloop: LOOP
            SET mydone = 0, myid = 0;
            SELECT t.`TransactionID` INTO myid FROM `BankTransactions` t
                WHERE t.`ClubID` = myclub AND t.`TreasuryEntryID` IS NULL AND (t.`Status` = 'outgoing' OR (t.`Status` = 'not_fee' AND t.`NotFeeType` <> ''))
                  AND NOT EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE e.`TransactionID` = t.`TransactionID` AND e.`Source` = 'bank_line')
                ORDER BY t.`BookingDate`, t.`TransactionID` LIMIT 1;
            IF IFNULL(myid, 0) = 0 THEN
                LEAVE lineloop;
            END IF;
            CALL `TreasuryLineEntryMake`(myid, 'auto', 0, NULL, '', myentry, mycode);
            IF IFNULL(myentry, 0) = 0 THEN
                LEAVE lineloop;
            END IF;
            SET mylines = mylines + 1;
        END LOOP;
        COMMIT;
        INSERT INTO `tmpTreasBackfill` VALUES (myclub, mypays, mylines);
        SET mydone = 0;
    END LOOP;
    CLOSE myclubs;
    SELECT 'backfill' AS _set, b.`ClubID`, b.`Payments`, b.`Lines` FROM `tmpTreasBackfill` b WHERE b.`Payments` > 0 OR b.`Lines` > 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasBackfill`;
END $$

DELIMITER ;
