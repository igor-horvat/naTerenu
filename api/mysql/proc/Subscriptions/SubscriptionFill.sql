USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionFill`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionFill`(
    IN _ClubID INT UNSIGNED,   -- one club; 0 = every club that is not requested and not closed
    IN _Today  DATE            -- Zagreb's day, from the API (a test stands on another one)
)
MyProc:BEGIN
    -- HOW EACH CLUB STANDS (task 84, PLAN §4.29): the dates of the view ClubCover with the state of _Today, into tmpSubscription. Pretplate,
    -- the club's own page and the mails read this.
    --   State      none (not begun: in setup) | free (the free days, the pilot's year) | paid | soon (covered for at most
    --              subscription_remind_before_days more) | late (something to pay and the last covered day has passed) | core (the free
    --              days are over and the club is on the free plan with no add-on: nothing to pay, the core works)
    --   Covered    free | paid | '': what covers, or covered, the last day
    --   IsReadOnly 1 = on its own the club could write nothing new in what it had (late past OpenUntil, or core)
    --   NextFrom   the first day not covered; AnchorDay the day of the month its periods begin on (the last payment's while they follow each other)
    -- Internal: the caller checked who asks. Selects nothing.
    DECLARE mybefore INT DEFAULT IFNULL((SELECT CAST(c.`ConfigValue` AS UNSIGNED) FROM `AppConfig` c WHERE c.`ConfigKey` = 'subscription_remind_before_days'), 14);
    DROP TEMPORARY TABLE IF EXISTS `tmpSubscription`;
    CREATE TEMPORARY TABLE `tmpSubscription` (
        `ClubID`       INT UNSIGNED NOT NULL PRIMARY KEY,
        `HasRow`       TINYINT UNSIGNED NOT NULL,
        `PlanID`       TINYINT UNSIGNED NOT NULL,
        `Courts`       TINYINT UNSIGNED NOT NULL,
        `Pilot`        TINYINT UNSIGNED NOT NULL,
        `Period`       VARCHAR(5) COLLATE utf8mb4_unicode_ci NOT NULL,
        `AgreedCents`  INT UNSIGNED NULL,
        `Due`          TINYINT UNSIGNED NOT NULL,
        `Beta`         TINYINT UNSIGNED NOT NULL,
        `FreeUntil`    DATE NULL,
        `PaidUntil`    DATE NULL,
        `CoveredUntil` DATE NULL,
        `OpenUntil`    DATE NULL,
        `NextFrom`     DATE NULL,
        `AnchorDay`    TINYINT UNSIGNED NULL,
        `Covered`      VARCHAR(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `IsReadOnly`   TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `State`        VARCHAR(5) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none'
    ) ENGINE=InnoDB;
    INSERT INTO `tmpSubscription` (`ClubID`, `HasRow`, `PlanID`, `Courts`, `Pilot`, `Period`, `AgreedCents`, `Due`, `Beta`, `FreeUntil`, `PaidUntil`,
                                   `CoveredUntil`, `OpenUntil`, `NextFrom`)
        SELECT v.`ClubID`, v.`HasRow`, v.`PlanID`, v.`Courts`, v.`Pilot`, v.`Period`, v.`AgreedCents`, v.`Due`, v.`Beta`, v.`FreeUntil`, v.`PaidUntil`,
               v.`CoveredUntil`, v.`OpenUntil`, v.`CoveredUntil` + INTERVAL 1 DAY
        FROM `ClubCover` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        WHERE IF(IFNULL(_ClubID, 0) > 0, v.`ClubID` = _ClubID, c.`Status` NOT IN ('requested', 'closed'));
    UPDATE `tmpSubscription` t
        LEFT JOIN `SubscriptionPayments` p ON p.`ClubID` = t.`ClubID` AND p.`CancelledAt` IS NULL AND p.`PeriodUntil` = t.`CoveredUntil`
        SET t.`AnchorDay` = IFNULL(p.`AnchorDay`, DAY(t.`NextFrom`)),
            t.`Covered` = IF(t.`PaidUntil` <=> t.`CoveredUntil`, 'paid', 'free'),
            t.`IsReadOnly` = IF(t.`OpenUntil` < _Today, 1, 0),
            t.`State` = CASE
                WHEN t.`CoveredUntil` < _Today THEN IF(t.`Due` = 1, 'late', 'core')
                WHEN DATEDIFF(t.`CoveredUntil`, _Today) <= mybefore THEN 'soon'
                WHEN t.`PaidUntil` >= _Today THEN 'paid'
                ELSE 'free' END
        WHERE t.`CoveredUntil` IS NOT NULL;
END $$

DELIMITER ;
