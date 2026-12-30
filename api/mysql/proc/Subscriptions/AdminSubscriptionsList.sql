USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionsList`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionsList`(
    IN _AdminUserID INT UNSIGNED,
    IN _Today       DATE
)
MyProc:BEGIN
    -- OUR PRETPLATE (task 84, PLAN §4.29): every club that is not requested or closed with how it stands, the settings (AppConfig subscription_*),
    -- the price lists, and whether everything is still open (beta_all_free). Our admin only (115203). Codes: 115203.
    -- Sets: subscriptions (SubscriptionsOut), settings [{ ConfigKey, ConfigValue }], prices, flags { BetaAllFree }.
    DECLARE mycode INT DEFAULT 0;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `SubscriptionFill`(0, _Today);
    CALL `SubscriptionPeriodsFill`(1, NULL, _Today);
    CALL `SubscriptionsOut`();
    SELECT 'settings' AS _set, c.`ConfigKey`, c.`ConfigValue` FROM `AppConfig` c WHERE c.`ConfigKey` LIKE 'subscription\_%' ORDER BY c.`ConfigKey`;
    SELECT 'prices' AS _set, DATE_FORMAT(x.`ValidFrom`, '%Y-%m-%d') AS `ValidFrom`, x.`Tier1Max`, x.`Tier1Cents`, x.`Tier2Max`, x.`Tier2Cents`,
           x.`Tier3Cents`, x.`CourtCents`, x.`YearMonths`, x.`SetAt`,
           IF(x.`ValidFrom` = (SELECT MAX(z.`ValidFrom`) FROM `SubscriptionPrices` z WHERE z.`ValidFrom` <= _Today), 1, 0) AS `IsNow`
        FROM `SubscriptionPrices` x ORDER BY x.`ValidFrom` DESC;
    SELECT 'flags' AS _set, IFNULL((SELECT IF(LOWER(TRIM(g.`ConfigValue`)) IN ('1', 'true', 'yes', 'on'), 1, 0) FROM `AppConfig` g
                                    WHERE g.`ConfigKey` = 'beta_all_free'), 0) AS `BetaAllFree`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
