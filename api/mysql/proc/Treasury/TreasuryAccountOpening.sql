USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryAccountOpening`;
DELIMITER $$
CREATE PROCEDURE `TreasuryAccountOpening`(
    IN  _AccountID INT UNSIGNED,
    OUT _Cents     BIGINT,
    OUT _Date      DATE
)
MyProc:BEGIN
    -- AN ACCOUNT'S OPENING BALANCE AND ITS DAY (PLAN §4.14 step 1; task 22): the cash box's from TreasuryAccounts, a bank
    -- account's from ClubBankAccounts (Postavke kluba; one fact, one place). NULL day = from the first entry. Internal.
    DECLARE mykind VARCHAR(4) DEFAULT '';
    DECLARE mybank INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Cents = 0, _Date = NULL;
    SELECT a.`Kind`, IFNULL(a.`BankAccountID`, 0), IFNULL(a.`OpeningCents`, 0), a.`OpeningDate` INTO mykind, mybank, _Cents, _Date
        FROM `TreasuryAccounts` a WHERE a.`AccountID` = _AccountID LIMIT 1;
    IF mykind = 'bank' THEN
        SELECT IFNULL(b.`OpeningBalance`, 0), b.`OpeningDate` INTO _Cents, _Date FROM `ClubBankAccounts` b WHERE b.`BankAccountID` = mybank LIMIT 1;
    END IF;
    SET _Cents = IFNULL(_Cents, 0);
END $$

DELIMITER ;
