USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CreditRefundLineLink`;
DELIMITER $$
CREATE PROCEDURE `CreditRefundLineLink`(
    IN  _TransactionID INT UNSIGNED,
    IN  _RefundID      INT UNSIGNED,     -- 0 = the one prepared bank refund that fits the line, if exactly one does
    IN  _ByUserID      INT UNSIGNED,
    IN  _ByName        VARCHAR(101),
    OUT _Linked        INT UNSIGNED      -- the refund paid by the line; 0 = none
)
MyProc:BEGIN
    -- A CREDIT PAID BACK BY BANK MEETS ITS STATEMENT LINE (task 77; internal, inside the caller's transaction: BankLineMatch for
    -- each new outgoing line, ClubCreditRefundLink by hand). The line: outgoing, of the refund's club, THE SAME AMOUNT, and the
    -- same IBAN when both have one; with _RefundID 0 only when exactly one prepared refund fits. The refund is paid (the line's
    -- day), and the line's suggested expense entry is booked as type 'refund', Source 'refund', with the member: a bank entry is
    -- never typed twice, and Blagajna does not storno it (cancel the refund instead).
    DECLARE myclub, myentry, myrefund, mymember, mycount INT UNSIGNED DEFAULT 0;
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mystatus VARCHAR(12) DEFAULT '';
    DECLARE myamount INT UNSIGNED DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE myiban VARCHAR(34) DEFAULT '';
    DECLARE mydesc VARCHAR(140) DEFAULT '';
    DECLARE myentrystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Linked = 0;
    SELECT t.`ClubID`, t.`Direction`, t.`Status`, t.`AmountCents`, t.`BookingDate`, UPPER(REPLACE(t.`PartyIban`, ' ', '')), IFNULL(t.`TreasuryEntryID`, 0)
        INTO myclub, mydir, mystatus, myamount, myday, myiban, myentry
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR mydir <> 'out' OR mystatus <> 'outgoing'
       OR EXISTS (SELECT 1 FROM `CreditRefunds` r WHERE r.`TransactionID` = _TransactionID AND r.`Status` = 'paid') THEN
        LEAVE MyProc;
    END IF;
    IF IFNULL(_RefundID, 0) > 0 THEN
        SET myrefund = IFNULL((SELECT r.`RefundID` FROM `CreditRefunds` r
                               WHERE r.`RefundID` = _RefundID AND r.`ClubID` = myclub AND r.`Method` = 'bank' AND r.`Status` = 'prepared'
                                 AND r.`AmountCents` = myamount), 0);
    ELSE
        SET mycount = IFNULL((SELECT COUNT(*) FROM `CreditRefunds` r
                              WHERE r.`ClubID` = myclub AND r.`Method` = 'bank' AND r.`Status` = 'prepared' AND r.`AmountCents` = myamount
                                AND (r.`PayeeIban` = '' OR myiban = '' OR r.`PayeeIban` = myiban)), 0);
        IF mycount = 1 THEN
            SET myrefund = (SELECT r.`RefundID` FROM `CreditRefunds` r
                            WHERE r.`ClubID` = myclub AND r.`Method` = 'bank' AND r.`Status` = 'prepared' AND r.`AmountCents` = myamount
                              AND (r.`PayeeIban` = '' OR myiban = '' OR r.`PayeeIban` = myiban) LIMIT 1);
        END IF;
    END IF;
    IF IFNULL(myrefund, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT r.`MemberID`, r.`Description` INTO mymember, mydesc FROM `CreditRefunds` r WHERE r.`RefundID` = myrefund;
    IF myentry > 0 THEN
        SET myentrystatus = IFNULL((SELECT e.`Status` FROM `TreasuryEntries` e WHERE e.`EntryID` = myentry), '');
        UPDATE `TreasuryEntries` SET `Type` = 'refund', `Status` = 'booked', `Source` = 'refund', `MemberID` = mymember,
               `Description` = LEFT(IF(mydesc = '', `Description`, mydesc), 300)
            WHERE `EntryID` = myentry AND `Status` IN ('suggested', 'booked') AND `StornoByEntryID` IS NULL AND `StornoOfEntryID` IS NULL;
    END IF;
    UPDATE `CreditRefunds` SET `Status` = 'paid', `PaidOn` = myday, `TransactionID` = _TransactionID, `TreasuryEntryID` = NULLIF(myentry, 0)
        WHERE `RefundID` = myrefund;
    SET _Linked = myrefund;
END $$

DELIMITER ;
