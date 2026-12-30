USE `naTerenu`;

-- UNTIL WHEN IS A CLUB COVERED, AND WHAT MAY IT WRITE (view; task 84, PLAN §4.29, §5.1): THE ONE PLACE OF THE RULE. ClubEffectivePlanGet
-- (one club, the gate), ClubsMine (the clients' read-only list), SubscriptionFill (Pretplate, the club's page, the mails) and
-- PlanLossFill (before the switch) all read it. Twin: subscriptionRules.ts coverOf.
--   FreeUntil     the last free day, never before the day charging starts (AppConfig subscription_starts_on)
--   PaidUntil     the last day of the payments that are not cancelled
--   CoveredUntil  the later of the two. NULL = the club has not begun (no ClubSubscriptions row: in setup)
--   OpenUntil     CoveredUntil and the days of patience (subscription_grace_days), for a club that has something to pay
--   EffPlanID / EffCourts   what it may write now: everything while it has not begun or is free; its plan and its add-on until
--                 OpenUntil; else the free core. EVERYTHING FOR EVERYBODY while AppConfig beta_all_free is on (nothing is written:
--                 switched off, the club's own state is back)
-- "Today" is Zagreb's day.
CREATE OR REPLACE VIEW `ClubCover` AS
SELECT x.`ClubID`, x.`PlanID`, x.`HasRow`, x.`Courts`, x.`Pilot`, x.`Period`, x.`AgreedCents`, x.`FreeUntil`, x.`PaidUntil`, x.`CoveredUntil`,
       IF(x.`Due` = 1, x.`CoveredUntil` + INTERVAL x.`Grace` DAY, x.`CoveredUntil`) AS `OpenUntil`, x.`Due`, x.`Beta`,
       IF(x.`Beta` = 1 OR x.`HasRow` = 0 OR x.`FreeUntil` >= x.`Today`, 2,
          IF(x.`CoveredUntil` + INTERVAL x.`Grace` DAY >= x.`Today`, x.`PlanID`, 1)) AS `EffPlanID`,
       IF(x.`Beta` = 1 OR x.`HasRow` = 0 OR x.`FreeUntil` >= x.`Today`, 1,
          IF(x.`CoveredUntil` + INTERVAL x.`Grace` DAY >= x.`Today`, x.`Courts`, 0)) AS `EffCourts`
FROM (
    SELECT y.*, GREATEST(y.`FreeUntil`, IFNULL(y.`PaidUntil`, y.`FreeUntil`)) AS `CoveredUntil`
    FROM (
        SELECT c.`ClubID`, c.`PlanID`, IF(s.`ClubID` IS NULL, 0, 1) AS `HasRow`, IFNULL(s.`Courts`, 0) AS `Courts`, IFNULL(s.`Pilot`, 0) AS `Pilot`,
               IFNULL(s.`Period`, 'month') AS `Period`, s.`AgreedCents`, IF(c.`PlanID` > 1 OR s.`Courts` = 1, 1, 0) AS `Due`,
               IF(s.`ClubID` IS NULL, NULL, GREATEST(IFNULL(s.`FreeUntil`, DATE('2026-01-01')),
                   IFNULL((SELECT DATE(g.`ConfigValue`) FROM `AppConfig` g WHERE g.`ConfigKey` = 'subscription_starts_on'), DATE('2026-01-01')) - INTERVAL 1 DAY)) AS `FreeUntil`,
               (SELECT MAX(p.`PeriodUntil`) FROM `SubscriptionPayments` p WHERE p.`ClubID` = c.`ClubID` AND p.`CancelledAt` IS NULL) AS `PaidUntil`,
               IFNULL((SELECT CAST(g.`ConfigValue` AS UNSIGNED) FROM `AppConfig` g WHERE g.`ConfigKey` = 'subscription_grace_days'), 0) AS `Grace`,
               -- The same truthy values RuntimeFlagsService.asBool accepts.
               IFNULL((SELECT IF(LOWER(TRIM(g.`ConfigValue`)) IN ('1', 'true', 'yes', 'on'), 1, 0) FROM `AppConfig` g
                       WHERE g.`ConfigKey` = 'beta_all_free'), 0) AS `Beta`,
               DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS `Today`
        FROM `Clubs` c
        LEFT JOIN `ClubSubscriptions` s ON s.`ClubID` = c.`ClubID`
    ) y
) x;
