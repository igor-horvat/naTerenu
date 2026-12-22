USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeaturesGet`;
DELIMITER $$
CREATE PROCEDURE `ClubFeaturesGet`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 69, PLAN §4.17): what ONE club is offered and has on, into tmpClubFeatures (ClubFeaturesFill's rows:
    -- ClubID, Feature, Task, Offered, Enabled, IsOn, SortOrder). The twin of clubRules.ts clubFeatures(); ClubGet,
    -- ClubFeatureSet and ClubFeatureCheck read it. No access check: the caller has made its own.
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpFeatureClubs` (`ClubID`) VALUES (IFNULL(_ClubID, 0));
    CALL `ClubFeaturesFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
END $$

DELIMITER ;
