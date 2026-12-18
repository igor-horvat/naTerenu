USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryLineEntryMake`;
DELIMITER $$
CREATE PROCEDURE `TreasuryLineEntryMake`(
    IN  _TransactionID INT UNSIGNED,
    IN  _Mode          VARCHAR(10),      -- auto (by the line's status) | transfer (an OUTGOING line is a withdrawal into the cash box)
    IN  _LinkEntryID   INT UNSIGNED,     -- a transfer: the hand-typed transfer to link (0 = the only one that fits, else a new one)
    IN  _ByUserID      INT UNSIGNED,
    IN  _ByName        VARCHAR(101),
    OUT _EntryID       INT UNSIGNED,
    OUT _Code          INT               -- 0 | 117636 the line is not open for that | 117942 that transfer does not fit the line
)
MyProc:BEGIN
    -- A STATEMENT LINE'S TREASURY ENTRY (PLAN §4.5 steps 2 and 4, §4.14 steps 2-3; task 22). A BANK ENTRY IS NEVER TYPED TWICE: it
    -- comes from the line, and a line that has its entry (TreasuryEntryID) gets no second one. INSIDE THE CALLER'S TRANSACTION:
    --   auto, an OUTGOING line           a SUGGESTED expense on the line's account (Type '', the party as the partner, the line's
    --                                    text): the treasurer completes it (ClubTreasuryEntrySave) -- BankLineMatch calls this
    --                                    for every outgoing line, so an import makes them at once
    --   auto, a line "NOT A FEE"         an INCOME entry with the line's NotFeeType (ClubBankLineNotFee)
    --   auto, "not a fee" = 'transfer'   A DEPOSIT FROM THE CASH BOX: the hand-typed transfer cash -> this account of the same
    --                                    amount not yet linked to a line (the one named, else the only one within 10 days), or a
    --                                    new transfer from the line (its isplatnica on the cash side)
    --   transfer, an OUTGOING line       A WITHDRAWAL INTO THE CASH BOX: the same, the other way (bank -> cash, its uplatnica);
    --                                    the line's suggested expense goes (a suggestion never typed and never numbered -- THE
    --                                    ONLY ROW OF TreasuryEntries EVER DELETED -- its attachments moved to the transfer)
    -- Every new row through TreasuryEntryInsert. Internal; selects nothing.
    DECLARE myclub, mybankacc, myacc, mycash, myold, mylink INT UNSIGNED DEFAULT 0;
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mystatus VARCHAR(12) DEFAULT '';
    DECLARE mynotfee VARCHAR(12) DEFAULT '';
    DECLARE myamount BIGINT DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE myparty VARCHAR(140) DEFAULT '';
    DECLARE mydesc VARCHAR(500) DEFAULT '';
    DECLARE mynote VARCHAR(300) DEFAULT '';
    DECLARE myoldstatus VARCHAR(10) DEFAULT '';
    DECLARE myoldno INT UNSIGNED DEFAULT NULL;
    DECLARE myn INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _EntryID = 0, _Code = 0;
    SELECT t.`ClubID`, t.`BankAccountID`, t.`Direction`, t.`Status`, t.`NotFeeType`, t.`AmountCents`, t.`BookingDate`, t.`PartyName`, t.`Description`,
           t.`Note`, IFNULL(t.`TreasuryEntryID`, 0)
        INTO myclub, mybankacc, mydir, mystatus, mynotfee, myamount, myday, myparty, mydesc, mynote, myold
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SET _Code = 117636; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(myclub);
    SET myacc = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`BankAccountID` = mybankacc LIMIT 1), 0);
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
    IF myacc = 0 OR mycash = 0 THEN
        SET _Code = 117636; LEAVE MyProc;
    END IF;

    IF IFNULL(_Mode, 'auto') = 'transfer' THEN
        -- an outgoing line whose entry is still the suggestion (or none)
        IF mydir <> 'out' OR mystatus <> 'outgoing' THEN
            SET _Code = 117636; LEAVE MyProc;
        END IF;
        IF myold > 0 THEN
            SELECT e.`Status`, e.`CashDocNo` INTO myoldstatus, myoldno FROM `TreasuryEntries` e WHERE e.`EntryID` = myold;
            IF myoldstatus <> 'suggested' OR myoldno IS NOT NULL THEN
                SET _Code = 117636; LEAVE MyProc;
            END IF;
        END IF;
        SET mylink = 0;
        IF IFNULL(_LinkEntryID, 0) > 0 THEN
            SET mylink = IFNULL((SELECT e.`EntryID` FROM `TreasuryEntries` e
                                 WHERE e.`EntryID` = _LinkEntryID AND e.`ClubID` = myclub AND e.`Kind` = 'transfer' AND e.`AccountID` = myacc
                                   AND e.`ToAccountID` = mycash AND e.`AmountCents` = myamount AND e.`TransactionID` IS NULL
                                   AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL LIMIT 1), 0);
            IF mylink = 0 THEN
                SET _Code = 117942; LEAVE MyProc;
            END IF;
        ELSE
            SET myn = (SELECT COUNT(*) FROM `TreasuryEntries` e
                       WHERE e.`ClubID` = myclub AND e.`Kind` = 'transfer' AND e.`AccountID` = myacc AND e.`ToAccountID` = mycash AND e.`AmountCents` = myamount
                         AND e.`TransactionID` IS NULL AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL
                         AND ABS(DATEDIFF(e.`EntryDate`, myday)) <= 10);
            IF myn = 1 THEN
                SET mylink = (SELECT e.`EntryID` FROM `TreasuryEntries` e
                              WHERE e.`ClubID` = myclub AND e.`Kind` = 'transfer' AND e.`AccountID` = myacc AND e.`ToAccountID` = mycash AND e.`AmountCents` = myamount
                                AND e.`TransactionID` IS NULL AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL
                                AND ABS(DATEDIFF(e.`EntryDate`, myday)) <= 10 LIMIT 1);
            END IF;
        END IF;
        IF mylink > 0 THEN
            UPDATE `TreasuryEntries` SET `TransactionID` = _TransactionID, `UpdatedByUserID` = NULLIF(_ByUserID, 0), `UpdatedByName` = LEFT(IFNULL(_ByName, ''), 101),
                   `UpdatedAt` = NOW()
                WHERE `EntryID` = mylink;
            SET _EntryID = mylink;
        ELSE
            CALL `TreasuryEntryInsert`(myclub, myacc, mycash, myday, 'transfer', myamount, '', 'booked', 'bank_line',
                LEFT(IF(TRIM(mydesc) = '', 'Podizanje gotovine s računa', mydesc), 300), myparty, NULL, NULL, '', NULL, NULL, _TransactionID, NULL,
                _ByUserID, _ByName, _EntryID);
        END IF;
        IF myold > 0 THEN
            UPDATE `TreasuryFiles` SET `EntryID` = _EntryID WHERE `EntryID` = myold;
            DELETE FROM `TreasuryEntries` WHERE `EntryID` = myold AND `Status` = 'suggested' AND `CashDocNo` IS NULL;
        END IF;
        UPDATE `BankTransactions` SET `TreasuryEntryID` = _EntryID WHERE `TransactionID` = _TransactionID;
        LEAVE MyProc;
    END IF;

    -- auto: by the line's status; a line that has its entry gets none again
    IF myold > 0 THEN
        SET _EntryID = myold; LEAVE MyProc;
    END IF;
    IF mydir = 'out' AND mystatus = 'outgoing' THEN
        CALL `TreasuryEntryInsert`(myclub, myacc, NULL, myday, 'out', myamount, '', 'suggested', 'bank_line', LEFT(mydesc, 300), myparty, NULL, NULL, '',
            NULL, NULL, _TransactionID, NULL, _ByUserID, _ByName, _EntryID);
    ELSEIF mydir = 'in' AND mystatus = 'not_fee' AND mynotfee = 'transfer' THEN
        SET mylink = 0;
        IF IFNULL(_LinkEntryID, 0) > 0 THEN
            SET mylink = IFNULL((SELECT e.`EntryID` FROM `TreasuryEntries` e
                                 WHERE e.`EntryID` = _LinkEntryID AND e.`ClubID` = myclub AND e.`Kind` = 'transfer' AND e.`AccountID` = mycash
                                   AND e.`ToAccountID` = myacc AND e.`AmountCents` = myamount AND e.`TransactionID` IS NULL
                                   AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL LIMIT 1), 0);
            IF mylink = 0 THEN
                SET _Code = 117942; LEAVE MyProc;
            END IF;
        ELSE
            SET myn = (SELECT COUNT(*) FROM `TreasuryEntries` e
                       WHERE e.`ClubID` = myclub AND e.`Kind` = 'transfer' AND e.`AccountID` = mycash AND e.`ToAccountID` = myacc AND e.`AmountCents` = myamount
                         AND e.`TransactionID` IS NULL AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL
                         AND ABS(DATEDIFF(e.`EntryDate`, myday)) <= 10);
            IF myn = 1 THEN
                SET mylink = (SELECT e.`EntryID` FROM `TreasuryEntries` e
                              WHERE e.`ClubID` = myclub AND e.`Kind` = 'transfer' AND e.`AccountID` = mycash AND e.`ToAccountID` = myacc AND e.`AmountCents` = myamount
                                AND e.`TransactionID` IS NULL AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL
                                AND ABS(DATEDIFF(e.`EntryDate`, myday)) <= 10 LIMIT 1);
            END IF;
        END IF;
        IF mylink > 0 THEN
            UPDATE `TreasuryEntries` SET `TransactionID` = _TransactionID, `UpdatedByUserID` = NULLIF(_ByUserID, 0), `UpdatedByName` = LEFT(IFNULL(_ByName, ''), 101),
                   `UpdatedAt` = NOW()
                WHERE `EntryID` = mylink;
            SET _EntryID = mylink;
        ELSE
            CALL `TreasuryEntryInsert`(myclub, mycash, myacc, myday, 'transfer', myamount, '', 'booked', 'bank_line',
                LEFT(IF(TRIM(mynote) <> '', mynote, IF(TRIM(mydesc) = '', 'Polog gotovine na račun', mydesc)), 300), myparty, NULL, NULL, '', NULL, NULL,
                _TransactionID, NULL, _ByUserID, _ByName, _EntryID);
        END IF;
    ELSEIF mydir = 'in' AND mystatus = 'not_fee' AND mynotfee <> '' THEN
        CALL `TreasuryEntryInsert`(myclub, myacc, NULL, myday, 'in', myamount, mynotfee, 'booked', 'bank_line',
            LEFT(IF(TRIM(mynote) <> '', mynote, mydesc), 300), myparty, NULL, NULL, '', NULL, NULL, _TransactionID, NULL, _ByUserID, _ByName, _EntryID);
    ELSE
        SET _Code = 117636; LEAVE MyProc;
    END IF;
    IF _EntryID > 0 THEN
        UPDATE `BankTransactions` SET `TreasuryEntryID` = _EntryID WHERE `TransactionID` = _TransactionID;
    END IF;
END $$

DELIMITER ;
