USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryEntryStornoDo`;
DELIMITER $$
CREATE PROCEDURE `TreasuryEntryStornoDo`(
    IN  _EntryID  INT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,
    IN  _ByName   VARCHAR(101),
    IN  _Reason   VARCHAR(300),
    OUT _StornoID INT UNSIGNED
)
MyProc:BEGIN
    -- A STORNO (PLAN §4.14 step 4: "a cash entry is never deleted: a mistake is a storno entry", step 5; task 22): a new entry
    -- through TreasuryEntryInsert -- the same account(s), kind, type, member, payment and line, THE AMOUNT NEGATIVE, dated TODAY
    -- (Zagreb; never inside a closed month), a cash entry's storno with the next number of the same kind -- and the original
    -- names it (StornoByEntryID, the reason). BOTH ROWS STAY. Nothing happens to an entry that is a storno or already has one.
    -- Called by ClubTreasuryEntryStorno (a person), TreasuryPaymentHook 'undone' (an undone payment) and TreasuryLineTakeBack (a
    -- line taken back), INSIDE THEIR TRANSACTION. Internal; selects nothing.
    DECLARE myclub, myacc, mytoacc, mymember, mypayment, myline, myof, myby INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(8) DEFAULT '';
    DECLARE mytype VARCHAR(20) DEFAULT '';
    DECLARE mystatus, mysource VARCHAR(10) DEFAULT '';
    DECLARE myamount BIGINT DEFAULT 0;
    DECLARE mydesc VARCHAR(300) DEFAULT '';
    DECLARE mypartner VARCHAR(140) DEFAULT '';
    DECLARE myoibenc VARCHAR(200) DEFAULT NULL;
    DECLARE myoibhash CHAR(64) DEFAULT NULL;
    DECLARE mydoc VARCHAR(60) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _StornoID = 0;
    SELECT e.`ClubID`, e.`AccountID`, IFNULL(e.`ToAccountID`, 0), e.`Kind`, e.`AmountCents`, e.`Type`, e.`Status`, e.`Source`, e.`Description`,
           e.`PartnerName`, e.`PartnerOibEnc`, e.`PartnerOibHash`, e.`DocumentNo`, IFNULL(e.`MemberID`, 0), IFNULL(e.`PaymentID`, 0),
           IFNULL(e.`TransactionID`, 0), IFNULL(e.`StornoOfEntryID`, 0), IFNULL(e.`StornoByEntryID`, 0)
        INTO myclub, myacc, mytoacc, mykind, myamount, mytype, mystatus, mysource, mydesc, mypartner, myoibenc, myoibhash, mydoc, mymember, mypayment,
             myline, myof, myby
        FROM `TreasuryEntries` e WHERE e.`EntryID` = _EntryID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR myof > 0 OR myby > 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `TreasuryEntryInsert`(myclub, myacc, NULLIF(mytoacc, 0), mytoday, mykind, -myamount, mytype, mystatus, mysource,
        LEFT(CONCAT('Storno: ', mydesc), 300), mypartner, myoibenc, myoibhash, mydoc, mymember, mypayment, myline, _EntryID, _ByUserID, _ByName, _StornoID);
    IF _StornoID > 0 THEN
        UPDATE `TreasuryEntries` SET `StornoByEntryID` = _StornoID, `StornoReason` = LEFT(TRIM(IFNULL(_Reason, '')), 300) WHERE `EntryID` = _EntryID;
    END IF;
END $$

DELIMITER ;
