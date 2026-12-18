USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryLineRelease`;
DELIMITER $$
CREATE PROCEDURE `TreasuryLineRelease`(
    IN _TransactionID INT UNSIGNED,
    IN _ByUserID      INT UNSIGNED,
    IN _ByName        VARCHAR(101)
)
MyProc:BEGIN
    -- A STATEMENT LINE WHOSE ENTRY WAS JUST STORNO'D FROM BLAGAJNA (ClubTreasuryEntryStorno; task 22) is free again, so the
    -- bank's money is never left without an entry: an OUTGOING line gets a new SUGGESTED expense at once (the "type it again"
    -- path for a closed month); an INCOMING line ("not a fee", a deposit) goes back to unmatched with AutoOff (only ever
    -- suggested again: BankLineMatch), as "Vratite" does on the statement. INSIDE THE CALLER'S TRANSACTION. Internal; selects nothing.
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mystatus VARCHAR(12) DEFAULT '';
    DECLARE myentry INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myafter VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT t.`Direction`, t.`Status` INTO mydir, mystatus FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    IF IFNULL(mydir, '') = '' THEN
        LEAVE MyProc;
    END IF;
    UPDATE `BankTransactions` SET `TreasuryEntryID` = NULL WHERE `TransactionID` = _TransactionID;
    IF mydir = 'out' THEN
        CALL `TreasuryLineEntryMake`(_TransactionID, 'auto', 0, _ByUserID, _ByName, myentry, mycode);
    ELSEIF mystatus = 'not_fee' THEN
        UPDATE `BankTransactions` SET `Status` = 'unmatched', `NotFeeType` = '', `Note` = '', `AutoOff` = 1, `MatchKind` = '',
               `DecidedByUserID` = NULLIF(_ByUserID, 0), `DecidedByName` = LEFT(IFNULL(_ByName, ''), 101), `DecidedAt` = NOW()
            WHERE `TransactionID` = _TransactionID;
        CALL `BankLineMatch`(_TransactionID, _ByUserID, _ByName, myafter);
    END IF;
END $$

DELIMITER ;
