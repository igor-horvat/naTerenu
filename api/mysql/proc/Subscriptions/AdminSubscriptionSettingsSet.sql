USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionSettingsSet`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionSettingsSet`(
    IN _AdminUserID INT UNSIGNED,
    IN _TrialDays   SMALLINT UNSIGNED,
    IN _StartsOn    DATE,
    IN _GraceDays   SMALLINT UNSIGNED,
    IN _BeforeDays  SMALLINT UNSIGNED,
    IN _AfterDays   SMALLINT UNSIGNED,
    IN _Iban        VARCHAR(34),        -- '' = no slip
    IN _Holder      VARCHAR(100),
    IN _Address     VARCHAR(150)
)
MyProc:BEGIN
    -- THE SUBSCRIPTION'S SETTINGS (task 84, PLAN §4.29; behind the step-up: our own IBAN is one of them; audited 'subscription.settings'): AppConfig
    -- subscription_*. The free days hold for a club that goes active from now on. The API checked the IBAN's checksum. Codes: 115203 | 117415 a
    -- number or the day out of range. Set: settings.
    DECLARE mycode INT DEFAULT 0;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND (_TrialDays IS NULL OR _TrialDays > 366 OR _StartsOn IS NULL OR _StartsOn < '2026-01-01' OR _GraceDays IS NULL OR _GraceDays > 90
        OR _BeforeDays IS NULL OR _BeforeDays > 60 OR _AfterDays IS NULL OR _AfterDays > 60) THEN
        SET mycode = 117415;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES
        ('subscription_trial_days', _TrialDays), ('subscription_starts_on', DATE_FORMAT(_StartsOn, '%Y-%m-%d')), ('subscription_grace_days', _GraceDays),
        ('subscription_remind_before_days', _BeforeDays), ('subscription_remind_after_days', _AfterDays),
        ('subscription_iban', TRIM(IFNULL(_Iban, ''))), ('subscription_holder', TRIM(IFNULL(_Holder, ''))), ('subscription_address', TRIM(IFNULL(_Address, '')))
        ON DUPLICATE KEY UPDATE `ConfigValue` = VALUES(`ConfigValue`);
    SELECT 'settings' AS _set, c.`ConfigKey`, c.`ConfigValue` FROM `AppConfig` c WHERE c.`ConfigKey` LIKE 'subscription\_%' ORDER BY c.`ConfigKey`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
