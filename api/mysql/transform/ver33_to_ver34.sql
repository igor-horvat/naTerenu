-- naTerenu DB v33 -> v34  THE CLUB'S SUBSCRIPTION: BY INVOICE, OUTSIDE THE APP, SWITCHED OFF (task 84; PLAN §4.29, §5.1, §6)
--
-- Adds: PlanFeatures (which feature belongs to which plan), ClubSubscriptions (per club: the add-on Tereni, the pilot's year, free until,
--       monthly or yearly, the agreed price, our note), SubscriptionPrices (the price lists, the proposed one first), SubscriptionCounts (the
--       members and courts of a period's first day, kept), SubscriptionPayments (recorded by hand, cancelled with a reason),
--       SubscriptionNotices (what a club was told and when), the view ClubCover (until when a club is covered and what it may write);
--       AppConfig subscription_* (free days, the day charging starts, days of patience, reminders, our IBAN: empty);
--       a ClubSubscriptions row for every club that is active or paused already.
-- S3: nothing new.
-- NOTHING CHANGES FOR ANY CLUB: beta_all_free is on, so every feature stays open; it is not touched here.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver33_to_ver34.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE VIEW, INSERT IGNORE, a guarded version row).

-- ---- PlanFeatures (as mysql/tables/388_PlanFeatures.sql) ---------------------------------------------------------------------
-- WHICH FEATURE BELONGS TO WHICH PLAN (task 84, PLAN §4.29): THE ONE LIST. ClubPlanCheck asks it before a write, ClubsMine sends the
-- read-only ones to the clients, our admin's switch-off list names them. clubRules.ts PLAN_FEATURES is its twin (subscriptions.spec.ts).
--   free     the core: always works
--   uprava   the plan "Uprava" (ClubPlans 2)
--   tereni   the add-on for clubs with courts (ClubSubscriptions.Courts)
-- A feature that is not in the club's plan is READ-ONLY, never hidden: it is seen and exported, nothing new is entered, nothing is
-- deleted. The rows are part of the schema's meaning, so they live in this file (like ClubPlans').
CREATE TABLE IF NOT EXISTS `PlanFeatures` (
    `Feature`   varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Need`      enum('free','uprava','tereni') COLLATE utf8mb4_unicode_ci NOT NULL,
    `SortOrder` smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`Feature`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `PlanFeatures` (`Feature`, `Need`, `SortOrder`) VALUES
    ('members', 'free', 10), ('membersRegister', 'free', 20), ('guardians', 'free', 30), ('signup', 'free', 40), ('calendar', 'free', 50),
    ('attendance', 'free', 60), ('cards', 'free', 70), ('chat', 'free', 80), ('announcements', 'free', 90), ('polls', 'free', 100),
    ('fees', 'free', 110), ('familyFees', 'free', 120), ('matches', 'free', 130), ('obligations', 'free', 140),
    ('medical', 'uprava', 210), ('coaches', 'uprava', 220), ('background', 'uprava', 230), ('treasury', 'uprava', 240),
    ('decisions', 'uprava', 250), ('votes', 'uprava', 260), ('volunteers', 'uprava', 270),
    ('courts', 'tereni', 310), ('booking', 'tereni', 320), ('courtPrices', 'tereni', 330), ('lessons', 'tereni', 340),
    ('ladder', 'tereni', 350), ('tournaments', 'tereni', 360)
ON DUPLICATE KEY UPDATE `Need` = VALUES(`Need`), `SortOrder` = VALUES(`SortOrder`);

-- ---- ClubSubscriptions (as mysql/tables/389_ClubSubscriptions.sql) -----------------------------------------------------------
-- A CLUB'S SUBSCRIPTION (task 84, PLAN §4.29): a record our staff keep by hand. NOTHING IS CHARGED AND NO INVOICE IS ISSUED HERE (the
-- invoices are made in another program). One row per club, made when it goes active (SubscriptionStart: the free days) or by our staff.
-- The plan itself is Clubs.PlanID (1 free, 2 uprava).
--   Courts       1 = the add-on Tereni
--   Pilot        1 = free for its first year under the pilot agreement: always with an end (FreeUntil)
--   FreeUntil    the last free day. Never before the day charging starts (AppConfig subscription_starts_on; the view ClubCover)
--   Period       month | year: how the club pays from its next period on
--   AgreedCents  the club's own monthly amount for everything it has, whatever its members and courts: it stays when the price list
--                changes. NULL = the price list (SubscriptionPrices)
--   Note         ours: the club never sees it
-- PAID UNTIL IS NOT HERE: it is the last day of the recorded payments (SubscriptionPayments), so the two can never disagree.
-- A club with no row (in setup) has not begun: everything is open to it. Staff columns only: no person of a club is here.
CREATE TABLE IF NOT EXISTS `ClubSubscriptions` (
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `Courts`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Pilot`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `FreeUntil`       date NULL DEFAULT NULL,
    `Period`          enum('month','year') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'month',
    `AgreedCents`     int(11) UNSIGNED NULL DEFAULT NULL,
    `Note`            varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`       datetime NULL DEFAULT NULL,
    `UpdatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ClubID`),
    KEY `IX_ClubSubscriptions_UpdatedBy` (`UpdatedByUserID`),
    CONSTRAINT `FK_ClubSubscriptions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- SubscriptionPrices (as mysql/tables/390_SubscriptionPrices.sql) ---------------------------------------------------------
-- OUR PRICE LIST, from which day (task 84, PLAN §4.29): PRICES ARE DATA. One row = the whole list from ValidFrom on; a period costs what
-- was in force on its FIRST day, so a changed price counts from the next period. Our staff add a row in the console (behind the
-- step-up; tomorrow at the earliest); a day that has come is never edited.
--   Tier1Max / Tier2Max   the last member of the first and the second step: "to 100", "to 250", above
--   Tier1..3Cents         Uprava, a month
--   CourtCents            Tereni, a month for each court
--   YearMonths            how many months a year costs
-- The seeded row is a PROPOSAL (PLAN §9 question 4), not the owner's decision; no club sees a price until our staff put it on a plan.
CREATE TABLE IF NOT EXISTS `SubscriptionPrices` (
    `ValidFrom`   date NOT NULL,
    `Tier1Max`    smallint(5) UNSIGNED NOT NULL,
    `Tier1Cents`  int(11) UNSIGNED NOT NULL,
    `Tier2Max`    smallint(5) UNSIGNED NOT NULL,
    `Tier2Cents`  int(11) UNSIGNED NOT NULL,
    `Tier3Cents`  int(11) UNSIGNED NOT NULL,
    `CourtCents`  int(11) UNSIGNED NOT NULL,
    `YearMonths`  tinyint(3) UNSIGNED NOT NULL DEFAULT '10',
    `SetAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `SetByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ValidFrom`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `SubscriptionPrices` (`ValidFrom`, `Tier1Max`, `Tier1Cents`, `Tier2Max`, `Tier2Cents`, `Tier3Cents`, `CourtCents`, `YearMonths`)
    VALUES ('2026-01-01', 100, 1900, 250, 2900, 4900, 1000, 10);

-- ---- SubscriptionCounts (as mysql/tables/391_SubscriptionCounts.sql) ---------------------------------------------------------
-- HOW MANY MEMBERS AND COURTS A PERIOD IS CHARGED FOR (task 84, PLAN §4.29): taken on the period's FIRST day and KEPT, so an amount does
-- not move with every sign-up. Written by SubscriptionCountsKeep only (the daily step; a recorded payment). A period paid before it
-- begins keeps the count of the day it was paid (CountedOn). Numbers only: nobody is named.
CREATE TABLE IF NOT EXISTS `SubscriptionCounts` (
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `PeriodFrom` date NOT NULL,
    `Members`    int(11) UNSIGNED NOT NULL,
    `CourtCount` smallint(5) UNSIGNED NOT NULL,
    `CountedOn`  date NOT NULL,
    PRIMARY KEY (`ClubID`, `PeriodFrom`),
    CONSTRAINT `FK_SubscriptionCounts_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- SubscriptionPayments (as mysql/tables/392_SubscriptionPayments.sql) -----------------------------------------------------
-- WHAT A CLUB PAID US (task 84, PLAN §4.29), typed by our staff when it is seen on our account. Never edited, never deleted: a wrong one
-- is cancelled with a reason, the last one first (the periods follow each other). The amount is what came; ExpectedCents what was asked.
--   PeriodFrom / PeriodUntil   the days it covers: the next Periods months or years from the first unpaid day
--   AnchorDay                  the day of the month its periods begin on (31 January -> 28 February -> 31 March)
--   InvoiceNo                  the invoice's number in the program that makes them
CREATE TABLE IF NOT EXISTS `SubscriptionPayments` (
    `PaymentID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `PaidOn`            date NOT NULL,
    `AmountCents`       int(11) UNSIGNED NOT NULL,
    `ExpectedCents`     int(11) UNSIGNED NOT NULL,
    `PlanID`            tinyint(3) UNSIGNED NOT NULL,
    `Courts`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Period`            enum('month','year') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Periods`           smallint(5) UNSIGNED NOT NULL,
    `PeriodFrom`        date NOT NULL,
    `PeriodUntil`       date NOT NULL,
    `AnchorDay`         tinyint(3) UNSIGNED NOT NULL,
    `InvoiceNo`         varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`              varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RecordedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `RecordedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledAt`       datetime NULL DEFAULT NULL,
    `CancelledByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`PaymentID`),
    KEY `IX_SubscriptionPayments_Club` (`ClubID`, `CancelledAt`, `PeriodUntil`),
    KEY `IX_SubscriptionPayments_RecordedBy` (`RecordedByUserID`),
    KEY `IX_SubscriptionPayments_CancelledBy` (`CancelledByUserID`),
    CONSTRAINT `FK_SubscriptionPayments_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- SubscriptionNotices (as mysql/tables/393_SubscriptionNotices.sql) -------------------------------------------------------
-- WHAT A CLUB WAS TOLD ABOUT ITS SUBSCRIPTION (task 84, PLAN §4.29), to its president and treasurer:
--   before / after   the one mail before and the one after the last covered day (AboutDay): once per day (UX_SubscriptionNotices_Once),
--                    so a new last day is a new pair. A round in which no mail went is taken back (SubscriptionNoticeDone)
--   switch           told that from AboutDay the features outside its plan are read-only: beta_all_free cannot be turned off while a
--                    club that would lose something was not told at least 30 days before (AdminFlagsSet, 117405). How = mail, or other:
--                    our staff told it another way and typed it in
-- No address and no name of anybody in the club.
CREATE TABLE IF NOT EXISTS `SubscriptionNotices` (
    `NoticeID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`   int(11) UNSIGNED NOT NULL,
    `Kind`     enum('before','after','switch') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AboutDay` date NOT NULL,
    `ToldOn`   date NOT NULL,
    `How`      enum('mail','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'mail',
    `Mails`    smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Note`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`NoticeID`),
    UNIQUE KEY `UX_SubscriptionNotices_Once` (`ClubID`, `Kind`, `AboutDay`),
    KEY `IX_SubscriptionNotices_By` (`ByUserID`),
    CONSTRAINT `FK_SubscriptionNotices_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- ClubCover (as mysql/tables/394_ClubCover.sql) ---------------------------------------------------------------------------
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

-- ---- AppConfig (as mysql/tables/35_AppConfig.sql) ----------------------------------------------------------------------------
INSERT IGNORE INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES
    ('subscription_trial_days', '60'),
    ('subscription_starts_on', '2027-09-01'),
    ('subscription_grace_days', '14'),
    ('subscription_remind_before_days', '14'),
    ('subscription_remind_after_days', '3'),
    ('subscription_iban', ''),
    ('subscription_holder', ''),
    ('subscription_address', '');

-- ---- the clubs that are active or paused already: their free days from the day of that status (the view never charges before
--      subscription_starts_on) ---------------------------------------------------------------------------------------------------
INSERT IGNORE INTO `ClubSubscriptions` (`ClubID`, `FreeUntil`, `StartedAt`)
    SELECT c.`ClubID`, DATE(IFNULL(c.`StatusAt`, NOW())) + INTERVAL 60 DAY, NOW() FROM `Clubs` c WHERE c.`Status` IN ('active', 'paused');

-- ---- the version --------------------------------------------------------------------------------------------------------------
INSERT INTO `VersionDB` (`Version`) SELECT 34 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 34);
