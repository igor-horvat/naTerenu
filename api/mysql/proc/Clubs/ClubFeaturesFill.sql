USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeaturesFill`;
DELIMITER $$
CREATE PROCEDURE `ClubFeaturesFill`()
MyProc:BEGIN
    -- INTERNAL (task 69, PLAN §4.17): WHAT EACH CLUB OF tmpFeatureClubs (ClubID) IS OFFERED AND HAS ON, into tmpClubFeatures
    -- (ClubID, Feature, Task, Offered, Enabled, IsOn, SortOrder): one row per club and feature of the list. THE ONE PLACE
    -- IN SQL that knows the features, the twin of clubRules.ts clubFeatures() / CLUB_FEATURES (and the library's), held
    -- together by clubFeatures.spec.ts (the list between the markers) and sports.db.spec.ts (every mix of kinds and switches).
    --   OFFERED: the club has an ACTIVE section of a sport whose kind offers it.
    --   ENABLED: the president's switch (ClubFeatureSwitches; no row = on).
    --   ON:      offered, built (Task 0: its task is done) and enabled.
    -- A feature still to come names its task (Task > 0): the console says "dolazi sa zadatkom N" and nothing is on.
    DROP TEMPORARY TABLE IF EXISTS `tmpClubFeatures`;
    CREATE TEMPORARY TABLE `tmpClubFeatures` (
        `ClubID`    INT UNSIGNED NOT NULL,
        `Feature`   VARCHAR(30) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Task`      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        `Offered`   TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Enabled`   TINYINT UNSIGNED NOT NULL DEFAULT 1,
        `IsOn`      TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `SortOrder` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`ClubID`, `Feature`)
    ) ENGINE=MEMORY;
    INSERT INTO `tmpClubFeatures` (`ClubID`, `Feature`, `Task`, `Offered`, `Enabled`, `SortOrder`)
        SELECT c.`ClubID`, f.`Feature`, f.`Task`,
               IF(EXISTS (SELECT 1 FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
                          WHERE s.`ClubID` = c.`ClubID` AND s.`Active` = 1 AND FIND_IN_SET(sp.`Kind`, f.`Kinds`) > 0), 1, 0),
               IFNULL(w.`Enabled`, 1), f.`SortOrder`
        FROM (SELECT DISTINCT t.`ClubID` FROM `tmpFeatureClubs` t) c
        CROSS JOIN (
            -- CLUB-FEATURES-BEGIN (Feature, Kinds that offer it, Task that builds it: 0 = built)
                      SELECT 'courts' AS `Feature`, 'racket' AS `Kinds`, 0 AS `Task`, 10 AS `SortOrder`
            UNION ALL SELECT 'booking', 'racket', 0, 20
            UNION ALL SELECT 'courtPrices', 'racket', 0, 30
            UNION ALL SELECT 'lessons', 'racket', 0, 40
            UNION ALL SELECT 'ladder', 'racket', 0, 50
            UNION ALL SELECT 'tournaments', 'racket', 0, 60
            UNION ALL SELECT 'matches', 'team', 0, 70
            -- CLUB-FEATURES-END
        ) f
        LEFT JOIN `ClubFeatureSwitches` w ON w.`ClubID` = c.`ClubID` AND w.`Feature` = f.`Feature` COLLATE utf8mb4_unicode_ci;
    UPDATE `tmpClubFeatures` SET `IsOn` = IF(`Offered` = 1 AND `Task` = 0 AND `Enabled` = 1, 1, 0);
END $$

DELIMITER ;
