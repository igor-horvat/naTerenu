USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdSetActive`;
DELIMITER $$
CREATE PROCEDURE `HouseholdSetActive`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE ismember INT DEFAULT 0;

    -- UserSettings.ActiveHouseholdID has no foreign key (it is table 33, Households
    -- is table 50, and createTablesInDB.sh runs them in that order). Membership is
    -- verified here instead, and re-checked on every read.
    SELECT COUNT(*) INTO ismember FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _UserID;

    IF ismember = 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    INSERT IGNORE INTO `UserSettings` (`UserID`) VALUES (_UserID);
    UPDATE `UserSettings` SET `ActiveHouseholdID` = _HouseholdID WHERE `UserID` = _UserID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
