USE `naTerenu`;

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
