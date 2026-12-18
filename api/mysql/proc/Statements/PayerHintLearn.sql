USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PayerHintLearn`;
DELIMITER $$
CREATE PROCEDURE `PayerHintLearn`(
    IN _TransactionID INT UNSIGNED,
    IN _MemberID      INT UNSIGNED
)
MyProc:BEGIN
    -- REMEMBER WHO PAID FOR WHOM (PLAN §4.5 step 2, §6 `PayerHint`; task 14): a bank line matched to a
    -- member (exactly, or accepted / picked by the treasurer) teaches the payer's IBAN hash and folded
    -- name for that member; the next line without a reference from that payer is SUGGESTED for them
    -- (BankLineMatch), never matched without a click. The one writer of PayerHints.
    -- Internal: selects nothing.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mykey, myname VARCHAR(140) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT t.`ClubID`, IFNULL(t.`PartyIbanHash`, ''), t.`PartyNameKey`, t.`PartyName` INTO myclub, myhash, mykey, myname
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR IFNULL(_MemberID, 0) = 0 OR (IFNULL(myhash, '') = '' AND IFNULL(mykey, '') = '') THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `PayerHints` (`ClubID`, `IbanHash`, `PayerName`, `NameKey`, `MemberID`)
        VALUES (myclub, IFNULL(myhash, ''), LEFT(IFNULL(myname, ''), 140), LEFT(IFNULL(mykey, ''), 140), _MemberID)
        ON DUPLICATE KEY UPDATE `Uses` = `Uses` + 1, `LastAt` = NOW(), `PayerName` = LEFT(IFNULL(myname, ''), 140);
END $$

DELIMITER ;
