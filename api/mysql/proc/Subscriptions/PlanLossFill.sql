USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PlanLossFill`;
DELIMITER $$
CREATE PROCEDURE `PlanLossFill`(
    IN _Day DATE               -- the day the switch would be turned: today, or a planned one
)
MyProc:BEGIN
    -- WHO WOULD LOSE WHAT IF beta_all_free WERE TURNED OFF ON _Day (task 84, PLAN §4.29), into tmpPlanLoss: every club that is not requested or closed
    -- whose own cover on that day (the view's dates, by the view's rule for EffPlanID / EffCourts with the beta off) does not hold Uprava, or Tereni while its
    -- sports offer it or it has a court. A club whose free days end before a planned day is on the list, so it can be told in time.
    -- LOSING = the features become READ-ONLY; nothing is hidden or deleted.
    --   Uses      which of them the club has data in ('treasury,votes'); medical and background are not looked at (THE SENSITIVE-DATA RULE:
    --             no proc of ours touches those tables), so they are never named here
    --   ToldOn / FromDay   the newest notice of the kind `switch`; IsTold 1 = some notice will be at least 30 days old on _Day and its day will have come
    -- Read by AdminPlanLossGet and by AdminFlagsSet (117405). Internal; selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpFeatureClubs` (`ClubID`) SELECT c.`ClubID` FROM `Clubs` c WHERE c.`Status` NOT IN ('requested', 'closed');
    CALL `ClubFeaturesFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpPlanLoss`;
    CREATE TEMPORARY TABLE `tmpPlanLoss` (
        `ClubID`      INT UNSIGNED NOT NULL PRIMARY KEY,
        `LosesUprava` TINYINT UNSIGNED NOT NULL,
        `LosesCourts` TINYINT UNSIGNED NOT NULL,
        `Uses`        VARCHAR(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `ToldOn`      DATE NULL,
        `FromDay`     DATE NULL,
        `IsTold`      TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
    INSERT INTO `tmpPlanLoss` (`ClubID`, `LosesUprava`, `LosesCourts`)
        SELECT v.`ClubID`, IF(v.`FreeUntil` < _Day AND (v.`PlanID` < 2 OR v.`OpenUntil` < _Day), 1, 0),
               IF(v.`FreeUntil` < _Day AND (v.`Courts` = 0 OR v.`OpenUntil` < _Day) AND (EXISTS (SELECT 1 FROM `tmpClubFeatures` f INNER JOIN `PlanFeatures` pf ON pf.`Feature` = f.`Feature` AND pf.`Need` = 'tereni'
                                                 WHERE f.`ClubID` = v.`ClubID` AND f.`Offered` = 1)
                                         OR EXISTS (SELECT 1 FROM `Places` p WHERE p.`ClubID` = v.`ClubID` AND p.`Kind` = 'court')), 1, 0)
        FROM `ClubCover` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` AND c.`Status` NOT IN ('requested', 'closed')
        WHERE v.`HasRow` = 1 AND v.`FreeUntil` < _Day;
    DELETE FROM `tmpPlanLoss` WHERE `LosesUprava` = 0 AND `LosesCourts` = 0;
    UPDATE `tmpPlanLoss` t SET t.`Uses` = CONCAT_WS(',',
        IF(t.`LosesUprava` = 1 AND EXISTS (SELECT 1 FROM `CoachProfiles` x WHERE x.`ClubID` = t.`ClubID`), 'coaches', NULL),
        IF(t.`LosesUprava` = 1 AND EXISTS (SELECT 1 FROM `TreasuryEntries` x WHERE x.`ClubID` = t.`ClubID`), 'treasury', NULL),
        IF(t.`LosesUprava` = 1 AND EXISTS (SELECT 1 FROM `Decisions` x WHERE x.`ClubID` = t.`ClubID`), 'decisions', NULL),
        IF(t.`LosesUprava` = 1 AND (EXISTS (SELECT 1 FROM `Votes` x WHERE x.`ClubID` = t.`ClubID`) OR EXISTS (SELECT 1 FROM `ClubStatutes` x WHERE x.`ClubID` = t.`ClubID`)), 'votes', NULL),
        IF(t.`LosesUprava` = 1 AND EXISTS (SELECT 1 FROM `VolunteerActions` x WHERE x.`ClubID` = t.`ClubID`), 'volunteers', NULL),
        IF(t.`LosesCourts` = 1 AND EXISTS (SELECT 1 FROM `Places` x WHERE x.`ClubID` = t.`ClubID` AND x.`Kind` = 'court'), 'courts', NULL),
        IF(t.`LosesCourts` = 1 AND EXISTS (SELECT 1 FROM `Bookings` x WHERE x.`ClubID` = t.`ClubID`), 'booking', NULL),
        IF(t.`LosesCourts` = 1 AND EXISTS (SELECT 1 FROM `CourtPriceRules` x WHERE x.`ClubID` = t.`ClubID`), 'courtPrices', NULL),
        IF(t.`LosesCourts` = 1 AND EXISTS (SELECT 1 FROM `LessonTypes` x WHERE x.`ClubID` = t.`ClubID`), 'lessons', NULL),
        IF(t.`LosesCourts` = 1 AND EXISTS (SELECT 1 FROM `Ladders` x WHERE x.`ClubID` = t.`ClubID`), 'ladder', NULL),
        IF(t.`LosesCourts` = 1 AND EXISTS (SELECT 1 FROM `Tournaments` x WHERE x.`ClubID` = t.`ClubID`), 'tournaments', NULL));
    UPDATE `tmpPlanLoss` t SET
        t.`ToldOn` = (SELECT x.`ToldOn` FROM `SubscriptionNotices` x WHERE x.`ClubID` = t.`ClubID` AND x.`Kind` = 'switch' ORDER BY x.`NoticeID` DESC LIMIT 1),
        t.`FromDay` = (SELECT x.`AboutDay` FROM `SubscriptionNotices` x WHERE x.`ClubID` = t.`ClubID` AND x.`Kind` = 'switch' ORDER BY x.`NoticeID` DESC LIMIT 1),
        t.`IsTold` = IF(EXISTS (SELECT 1 FROM `SubscriptionNotices` x WHERE x.`ClubID` = t.`ClubID` AND x.`Kind` = 'switch'
                                AND (x.`How` = 'other' OR x.`Mails` > 0) AND x.`ToldOn` <= _Day - INTERVAL 30 DAY AND x.`AboutDay` <= _Day), 1, 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpClubFeatures`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
END $$

DELIMITER ;
