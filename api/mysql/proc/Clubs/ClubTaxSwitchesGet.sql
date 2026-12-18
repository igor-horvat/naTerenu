USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTaxSwitchesGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTaxSwitchesGet`(
    IN  _ClubID       INT UNSIGNED,
    OUT _PlainCase    TINYINT UNSIGNED,   -- 1 = an udruga outside VAT that pays no profit tax
    OUT _OffersBooks  TINYINT UNSIGNED,   -- 1 = the two single-entry books may be generated (task 23)
    OUT _FiscalNotice TINYINT UNSIGNED    -- 1 = every money screen carries the "no fiscalized receipts" notice
)
MyProc:BEGIN
    -- WHAT THE TAX PROFILE SWITCHES (PLAN §3.1 step 2) -- THE one place the procs learn it, and
    -- the same rule as taxSwitches() in clubRules.ts (jest holds the two together):
    --   the plain case    an udruga, outside VAT, no profit tax: everything in the first
    --                     version works
    --   OffersBooks       knjiga blagajne and knjiga primitaka i izdataka are SINGLE-ENTRY
    --                     books: with double-entry bookkeeping the treasury entries and the
    --                     exports work and the two books are not offered
    --   FiscalNotice      in VAT, a profit-tax payer, or not an udruga: the club uses
    --                     everything, and every money screen carries "Na Terenu ne izdaje
    --                     fiskalizirane račune ni eRačune" (the fiscal module is Phase 4)
    -- A later task's proc that generates a book calls this and refuses when _OffersBooks = 0;
    -- a money screen's read hands _FiscalNotice to the client. Internal: selects nothing.
    SET _PlainCase = 0, _OffersBooks = 0, _FiscalNotice = 1;
    SELECT IF(c.`LegalForm` = 'udruga' AND c.`InVat` = 0 AND c.`ProfitTaxPayer` = 0, 1, 0),
           IF(c.`Bookkeeping` = 'single', 1, 0),
           IF(c.`LegalForm` = 'udruga' AND c.`InVat` = 0 AND c.`ProfitTaxPayer` = 0, 0, 1)
        INTO _PlainCase, _OffersBooks, _FiscalNotice
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
END $$

DELIMITER ;
