USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionPricesSet`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionPricesSet`(
    IN _AdminUserID INT UNSIGNED,
    IN _Today       DATE,
    IN _ValidFrom   DATE,
    IN _Tier1Max    SMALLINT UNSIGNED,
    IN _Tier1Cents  INT UNSIGNED,
    IN _Tier2Max    SMALLINT UNSIGNED,
    IN _Tier2Cents  INT UNSIGNED,
    IN _Tier3Cents  INT UNSIGNED,
    IN _CourtCents  INT UNSIGNED,
    IN _YearMonths  TINYINT UNSIGNED
)
MyProc:BEGIN
    -- A NEW PRICE LIST FROM A DAY (task 84, PLAN §4.29; behind the step-up, audited 'subscription.prices'): from tomorrow at the earliest, so a period
    -- that has begun keeps its price; a list whose day has not come may be typed again. An agreed price is not touched.
    -- Codes: 115203 | 117414 the day, the steps (the first below the second) or the months of a year (1 to 12). Set: prices { ValidFrom }.
    DECLARE mycode INT DEFAULT 0;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND (_ValidFrom IS NULL OR _ValidFrom <= _Today OR _ValidFrom > _Today + INTERVAL 3 YEAR OR IFNULL(_Tier1Max, 0) < 1
        OR _Tier2Max IS NULL OR _Tier2Max <= _Tier1Max OR _YearMonths IS NULL OR _YearMonths NOT BETWEEN 1 AND 12
        OR _Tier1Cents IS NULL OR _Tier2Cents IS NULL OR _Tier3Cents IS NULL OR _CourtCents IS NULL) THEN
        SET mycode = 117414;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `SubscriptionPrices` (`ValidFrom`, `Tier1Max`, `Tier1Cents`, `Tier2Max`, `Tier2Cents`, `Tier3Cents`, `CourtCents`, `YearMonths`, `SetAt`, `SetByUserID`)
        VALUES (_ValidFrom, _Tier1Max, _Tier1Cents, _Tier2Max, _Tier2Cents, _Tier3Cents, _CourtCents, _YearMonths, NOW(), _AdminUserID)
        ON DUPLICATE KEY UPDATE `Tier1Max` = VALUES(`Tier1Max`), `Tier1Cents` = VALUES(`Tier1Cents`), `Tier2Max` = VALUES(`Tier2Max`),
            `Tier2Cents` = VALUES(`Tier2Cents`), `Tier3Cents` = VALUES(`Tier3Cents`), `CourtCents` = VALUES(`CourtCents`),
            `YearMonths` = VALUES(`YearMonths`), `SetAt` = NOW(), `SetByUserID` = _AdminUserID;
    SELECT 'prices' AS _set, DATE_FORMAT(_ValidFrom, '%Y-%m-%d') AS `ValidFrom`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
