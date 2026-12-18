USE `naTerenu`;

-- A CLUB'S PLAN (PLAN §5.1, §9 question 4; Plans ported from weAndMe, per club instead of per user):
--   1 free     the core: members, guardians, calendar, attendance, chat, announcements, polls,
--              fees with slips and matching
--   2 uprava   "Uprava" (paid, later): the members list export, medical and coach registers,
--              criminal-record certificates, the treasury and the books, the decisions register
-- EVERY LIMIT GOES THROUGH ClubEffectivePlanGet / ClubPlanCheck, the one gate. While AppConfig
-- beta_all_free is on (it is, until the paid launch) a free club resolves as uprava; nothing is
-- written, so switching it off brings the free plan straight back. A club pays us by invoice,
-- outside the app: there is no store billing and no price is charged here (the prices are a
-- display hint; NULL = not decided).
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
