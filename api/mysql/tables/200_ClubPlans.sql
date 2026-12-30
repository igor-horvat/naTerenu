USE `naTerenu`;

-- A CLUB'S PLAN (PLAN §4.29, §5.1, §9 question 4; Plans ported from weAndMe, per club instead of per user):
--   1 free     the core: always works
--   2 uprava   "Uprava" (paid): the club's paperwork
-- Which feature belongs to which plan is PlanFeatures (with the add-on Tereni); until when a club is covered and what it may write
-- is the view ClubCover. EVERY WRITE OF A PAID FEATURE ASKS ClubPlanCheck -> ClubEffectivePlanGet, the one gate; reads and exports
-- never do. While AppConfig beta_all_free is on (it is, until the paid launch) everything is open to every club. A club pays us by
-- invoice, outside the app: there is no store billing. OUR PRICES ARE SubscriptionPrices (task 84); the two price columns here were
-- never used.
-- The rows are part of the schema's meaning, so they live in this file (like AppConfig's).
CREATE TABLE IF NOT EXISTS `ClubPlans` (
    `PlanID`       tinyint(3) UNSIGNED NOT NULL,
    `PlanKey`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    `PlanName`     varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- NULL = no limit.
    `MaxMembers`   int(11) UNSIGNED NULL DEFAULT NULL,
    `PriceMonthly` decimal(7,2) NULL DEFAULT NULL,
    `PriceYearly`  decimal(7,2) NULL DEFAULT NULL,
    `DateLC`       timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PlanID`),
    UNIQUE KEY `UK_ClubPlans_Key` (`PlanKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `ClubPlans` (`PlanID`, `PlanKey`, `PlanName`, `MaxMembers`, `PriceMonthly`, `PriceYearly`) VALUES
    (1, 'free',   'Besplatno', NULL, 0.00, 0.00),
    (2, 'uprava', 'Uprava',    NULL, NULL, NULL)
ON DUPLICATE KEY UPDATE `PlanKey` = VALUES(`PlanKey`);
