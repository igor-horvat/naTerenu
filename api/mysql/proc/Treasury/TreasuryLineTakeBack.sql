USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryLineTakeBack`;
DELIMITER $$
CREATE PROCEDURE `TreasuryLineTakeBack`(
    IN _TransactionID INT UNSIGNED,
    IN _ByUserID      INT UNSIGNED,
    IN _ByName        VARCHAR(101),
    IN _Reason        VARCHAR(300)
)
MyProc:BEGIN
    -- "VRATITE" ON A STATEMENT LINE THAT HAS ITS ENTRY (ClubBankLineReopen; task 22): a transfer typed BY HAND that was only
    -- linked to the line is unlinked (the cash really moved: it waits for its line again); an entry MADE FROM THE LINE is
    -- STORNO'D (dated today, both rows stay). The line's link is cleared; the caller puts the line back to unmatched.
    -- INSIDE THE CALLER'S TRANSACTION. Internal; selects nothing.
    DECLARE myentry, mystorno INT UNSIGNED DEFAULT 0;
    DECLARE mysource VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET myentry = IFNULL((SELECT t.`TreasuryEntryID` FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1), 0);
    IF myentry = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT e.`Source` INTO mysource FROM `TreasuryEntries` e WHERE e.`EntryID` = myentry;
    IF mysource = 'hand' THEN
        UPDATE `TreasuryEntries` SET `TransactionID` = NULL, `UpdatedByUserID` = NULLIF(_ByUserID, 0), `UpdatedByName` = LEFT(IFNULL(_ByName, ''), 101), `UpdatedAt` = NOW()
            WHERE `EntryID` = myentry;
    ELSEIF mysource = 'bank_line' THEN
        CALL `TreasuryEntryStornoDo`(myentry, _ByUserID, _ByName, _Reason, mystorno);
    END IF;
    UPDATE `BankTransactions` SET `TreasuryEntryID` = NULL WHERE `TransactionID` = _TransactionID;
END $$

DELIMITER ;
