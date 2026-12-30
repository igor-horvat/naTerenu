USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryEntryInsert`;
DELIMITER $$
CREATE PROCEDURE `TreasuryEntryInsert`(
    IN  _ClubID          INT UNSIGNED,
    IN  _AccountID       INT UNSIGNED,
    IN  _ToAccountID     INT UNSIGNED,    -- a transfer's account it reaches; NULL otherwise
    IN  _EntryDate       DATE,
    IN  _Kind            VARCHAR(8),      -- in | out | transfer
    IN  _AmountCents     BIGINT,          -- > 0; a storno's is negative
    IN  _Type            VARCHAR(20),
    IN  _Status          VARCHAR(10),     -- booked | suggested
    IN  _Source          VARCHAR(10),     -- hand | payment | bank_line | refund (task 77)
    IN  _Description     VARCHAR(300),
    IN  _PartnerName     VARCHAR(140),
    IN  _PartnerOibEnc   VARCHAR(200),
    IN  _PartnerOibHash  CHAR(64),
    IN  _DocumentNo      VARCHAR(60),
    IN  _MemberID        INT UNSIGNED,
    IN  _PaymentID       INT UNSIGNED,
    IN  _TransactionID   INT UNSIGNED,
    IN  _StornoOfEntryID INT UNSIGNED,
    IN  _ByUserID        INT UNSIGNED,
    IN  _ByName          VARCHAR(101),
    OUT _EntryID         INT UNSIGNED
)
MyProc:BEGIN
    -- THE ONE PLACE A TREASURY ENTRY IS MADE (PLAN §4.14 steps 2-5, §5.12; task 22) -- by hand (ClubTreasuryEntrySave), from a
    -- payment (TreasuryPaymentHook), from a statement line (TreasuryLineEntryMake), and a storno (TreasuryEntryStornoDo).
    -- MUST BE CALLED INSIDE THE CALLER'S TRANSACTION, after the caller checked who and what:
    --   1. THE DAY: a day inside a CLOSED month of the account (either account of a transfer) becomes the first open day
    --      (TreasuryOpenDayGet): a closed month never changes;
    --   2. THE CASH DOCUMENT: an entry that moves THE CASH BOX gets the next number of the year -- UPLATNICA when cash comes in
    --      (an income into the box, a transfer into it), ISPLATNICA when it goes out (an expense, a transfer out of it); a
    --      storno the next of the same kind -- from the locked counter row (CashNumberNext): no gaps, also under parallel
    --      requests, and a rolled-back entry takes its number back;
    --   3. the row, with who made it.
    -- Twin of the document rule: treasuryRules.ts cashDocKind. Internal; selects nothing.
    DECLARE myday, myday2 DATE DEFAULT NULL;
    DECLARE mycash INT UNSIGNED DEFAULT 0;
    DECLARE mydockind VARCHAR(12) DEFAULT NULL;
    DECLARE myno INT UNSIGNED DEFAULT NULL;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _EntryID = 0;
    IF IFNULL(_AccountID, 0) = 0 OR _EntryDate IS NULL OR IFNULL(_Kind, '') NOT IN ('in', 'out', 'transfer') OR IFNULL(_AmountCents, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `TreasuryOpenDayGet`(_AccountID, _EntryDate, myday);
    IF _Kind = 'transfer' AND IFNULL(_ToAccountID, 0) > 0 THEN
        CALL `TreasuryOpenDayGet`(_ToAccountID, _EntryDate, myday2);
        IF myday2 > myday THEN
            SET myday = myday2;
        END IF;
    END IF;
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'cash' LIMIT 1), 0);
    IF mycash > 0 AND _AccountID = mycash THEN
        SET mydockind = IF(_Kind = 'in', 'uplatnica', 'isplatnica');
    ELSEIF mycash > 0 AND _Kind = 'transfer' AND IFNULL(_ToAccountID, 0) = mycash THEN
        SET mydockind = 'uplatnica';
    END IF;
    IF mydockind IS NOT NULL THEN
        SET myyear = YEAR(myday);
        CALL `CashNumberNext`(_ClubID, myyear, mydockind, myno);
    END IF;
    INSERT INTO `TreasuryEntries` (`ClubID`, `AccountID`, `ToAccountID`, `EntryDate`, `Kind`, `AmountCents`, `Type`, `Status`, `Source`, `Description`,
            `PartnerName`, `PartnerOibEnc`, `PartnerOibHash`, `DocumentNo`, `MemberID`, `PaymentID`, `TransactionID`,
            `CashDocKind`, `CashDocYear`, `CashDocNo`, `StornoOfEntryID`, `CreatedByUserID`, `CreatedByName`)
        VALUES (_ClubID, _AccountID, IF(_Kind = 'transfer', NULLIF(_ToAccountID, 0), NULL), myday, _Kind, _AmountCents, IF(_Kind = 'transfer', '', LEFT(IFNULL(_Type, ''), 20)),
            IF(_Status = 'suggested', 'suggested', 'booked'), IF(_Source IN ('hand', 'payment', 'bank_line', 'refund'), _Source, 'hand'),
            LEFT(TRIM(IFNULL(_Description, '')), 300), LEFT(TRIM(IFNULL(_PartnerName, '')), 140), NULLIF(_PartnerOibEnc, ''), NULLIF(_PartnerOibHash, ''),
            LEFT(TRIM(IFNULL(_DocumentNo, '')), 60), NULLIF(_MemberID, 0), NULLIF(_PaymentID, 0), NULLIF(_TransactionID, 0),
            mydockind, myyear, myno, NULLIF(_StornoOfEntryID, 0), NULLIF(_ByUserID, 0), LEFT(IFNULL(_ByName, ''), 101));
    SET _EntryID = LAST_INSERT_ID();
END $$

DELIMITER ;
