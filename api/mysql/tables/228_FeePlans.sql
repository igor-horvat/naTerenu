USE `naTerenu`;

-- A FEE PLAN (PLAN §4.3 step 1, §6 `FeePlan`; task 12): WHAT A GROUP OR A CATEGORY PAYS, AND WHEN.
-- Kept by the treasurer or the president (ClubFeePlanSave); switched off, never deleted (charges
-- point at it).
--   PlanNo      the plan's number IN THE CLUB, 1..9999, the next free one, never reused and never
--               changed: IT IS P3 OF EVERY REFERENCE (HR01 <member>-<YYYYMM>-<plan><K>, FeeReference),
--               so a printed slip stays valid. 0 is the opening balance's.
--   IncomeType  membership (članarina: the same for every member of a category) | training
--               (trenarina, škola sporta: a service) | camp | event_fee (kotizacija) | other. THE
--               TYPE DECIDES THE TAX TREATMENT (RESEARCH §4.3); a charge copies it when issued.
--               NO INVOICE IS ISSUED by this version, whatever the type.
--   Rhythm      monthly   one charge per month of Months ('' = every month of the season)
--               term      one charge in each month of Months (the months a term starts: '9,2')
--               season    ONE charge per member and season: in the first run from Months' month
--                         (or the season's start), and later for who joined since
--               one_off   one charge, due on OneOffDate; its period is that month
--   DueDay      1..28: the day of the period's month a charge is due (not for one_off).
--   Categories  '' or 'active,supporting,...': the membership categories the plan applies to.
--               The groups are FeePlanGroups. A member is in the plan when they are NOW in one of
--               its groups (when it names groups) AND of one of its categories (when it names
--               categories); a plan that names neither reaches a member only through a rule
--               (MemberFeeRules.OtherPlanID).
CREATE TABLE IF NOT EXISTS `FeePlans` (
    `FeePlanID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SeasonID`         int(11) UNSIGNED NOT NULL,
    `PlanNo`           smallint(5) UNSIGNED NOT NULL,
    `Name`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `IncomeType`       enum('membership','training','camp','event_fee','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'membership',
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `Rhythm`           enum('monthly','season','term','one_off') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'monthly',
    `Months`           varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DueDay`           tinyint(3) UNSIGNED NOT NULL DEFAULT '15',
    `OneOffDate`       date NULL DEFAULT NULL,
    `Categories`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Active`           tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Note`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`FeePlanID`),
    UNIQUE KEY `UK_FeePlans_No` (`ClubID`, `PlanNo`),
    KEY `IX_FeePlans_Season` (`SeasonID`, `Active`),
    CONSTRAINT `FK_FeePlans_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_FeePlans_Seasons`
        FOREIGN KEY (`SeasonID`) REFERENCES `Seasons` (`SeasonID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
