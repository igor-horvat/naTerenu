USE `naTerenu`;

-- THE REMINDER STEPS AS A CLUB SETTING (koraci podsjetnika; PLAN §4.6 step 1, §6 `DunningStep`, §9
-- question 22; task 15): ONE ROW PER (club, step). NO ROW = THE PLAN'S DEFAULT for that step
-- (DunningStepsFill is the one place the defaults live in SQL; dunningRules.ts DUNNING_DEFAULTS is
-- its twin, dunning.spec.ts holds the two together):
--   StepKey   before    "podsjetnik" BEFORE the due date        Days -3   push + in-app
--             after     "podsjetnik" just after it              Days  7   push + e-mail with the slip
--             warning   "opomena"                               Days 21   e-mail with the slip and the card
--             monthly   "opomena" again, every Days days after the warning (Days 30)
--   Days      days from the due date (negative = before it); for `monthly` the interval.
--             The warning's Days is also "OWES LONG" for the coach's icon (the view MemberFeeState).
--   Enabled   each step can be switched off; nothing else stops the others.
--   Push      an alert in the app (Obavijesti) and a push; Email: a mail (WithSlip: the HUB-3A slips
--             of the charges attached as a PDF; WithCard: the member card in the same PDF).
--   TextHr / TextEn   THE CLUB'S TEXT in each language; NULL = OUR TEMPLATE (dunningRules.ts
--             DUNNING_TEXTS, served by the API). The receiver's language picks one. Placeholders:
--             {{club}} {{member}} {{amount}} {{due}}. Plain text (escaped in the mail).
-- Written by ClubDunningStepsSave only (the treasurer or the president; audited dunning.settings).
CREATE TABLE IF NOT EXISTS `DunningSteps` (
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `StepKey`         enum('before','after','warning','monthly') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Enabled`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Days`            smallint(6) NOT NULL,
    `Push`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Email`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithSlip`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithCard`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TextHr`          varchar(600) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `TextEn`          varchar(600) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `UpdatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `StepKey`),
    CONSTRAINT `FK_DunningSteps_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
