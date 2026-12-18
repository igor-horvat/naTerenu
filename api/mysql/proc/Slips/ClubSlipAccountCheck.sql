USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSlipAccountCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubSlipAccountCheck`(
    IN  _ClubID INT UNSIGNED,
    OUT _Code   INT              -- 0 = the club has a default account; 117624 = it has none
)
MyProc:BEGIN
    -- "A CLUB WITH NO DEFAULT IBAN CANNOT ISSUE SLIPS" (task 13; PLAN §4.0 "slips name the club's
    -- IBAN"): the one question every slip route asks before it draws one. The account is the
    -- club's DEFAULT ACTIVE one (ClubBankAccountSave keeps exactly one default while any is active;
    -- the president adds it in Postavke kluba, behind the step-up). Internal.
    SET _Code = IF(EXISTS (SELECT 1 FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID AND b.`IsDefault` = 1 AND b.`Active` = 1), 0, 117624);
END $$

DELIMITER ;
