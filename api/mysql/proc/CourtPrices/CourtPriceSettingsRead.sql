USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtPriceSettingsRead`;
DELIMITER $$
CREATE PROCEDURE `CourtPriceSettingsRead`(
    IN  _ClubID           INT UNSIGNED,
    OUT _Billing          VARCHAR(10),
    OUT _DueDays          SMALLINT UNSIGNED,
    OUT _LateCancel       VARCHAR(10),
    OUT _NoShowCents      INT UNSIGNED,
    OUT _StopOverdueCents INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 steps 12-15): HOW THE CLUB BILLS ITS COURTS, with the defaults where the club saved none (no
    -- row in CourtPriceSettings). courtPriceRules.ts DEFAULT_PRICE_SETTINGS is the twin (courtPrices.spec.ts reads these values).
    -- Selects nothing.
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    -- PRICE-DEFAULTS-BEGIN
    SET _Billing = 'booking', _DueDays = 8, _LateCancel = 'all', _NoShowCents = 0, _StopOverdueCents = 0;
    -- PRICE-DEFAULTS-END
    SELECT s.`Billing`, s.`DueDays`, s.`LateCancel`, s.`NoShowCents`, s.`StopOverdueCents`
        INTO _Billing, _DueDays, _LateCancel, _NoShowCents, _StopOverdueCents
        FROM `CourtPriceSettings` s WHERE s.`ClubID` = _ClubID LIMIT 1;
END $$

DELIMITER ;
