USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdUpdate`;
DELIMITER $$
CREATE PROCEDURE `HouseholdUpdate`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _Name        VARCHAR(60)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole INT DEFAULT -1;

    SELECT `Role` INTO myrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _UserID LIMIT 1;

    IF myrole < 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    UPDATE `Households`
        SET `Name` = IFNULL(NULLIF(TRIM(_Name), ''), `Name`)
        WHERE `HouseholdID` = _HouseholdID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
