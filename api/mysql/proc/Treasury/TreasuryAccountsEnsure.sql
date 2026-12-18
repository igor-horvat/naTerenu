USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryAccountsEnsure`;
DELIMITER $$
CREATE PROCEDURE `TreasuryAccountsEnsure`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S TREASURY ACCOUNTS EXIST (PLAN §4.14 step 1; task 22): the cash box (one per club: UK_TreasuryAccounts_Cash) and
    -- a row per bank account (ClubBankAccounts, active or not: a statement of an old account keeps its entries). Idempotent;
    -- called by every treasury proc before it reads or writes, and by the payment hook. Internal: no transaction, selects nothing.
    IF IFNULL(_ClubID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'cash') THEN
        INSERT IGNORE INTO `TreasuryAccounts` (`ClubID`, `Kind`, `OpeningCents`, `OpeningDate`) VALUES (_ClubID, 'cash', 0, NULL);
    END IF;
    IF EXISTS (SELECT 1 FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID
               AND NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`BankAccountID` = b.`BankAccountID`)) THEN
        INSERT IGNORE INTO `TreasuryAccounts` (`ClubID`, `Kind`, `BankAccountID`)
            SELECT b.`ClubID`, 'bank', b.`BankAccountID` FROM `ClubBankAccounts` b
            WHERE b.`ClubID` = _ClubID AND NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`BankAccountID` = b.`BankAccountID`)
            ORDER BY b.`BankAccountID`;
    END IF;
END $$

DELIMITER ;
