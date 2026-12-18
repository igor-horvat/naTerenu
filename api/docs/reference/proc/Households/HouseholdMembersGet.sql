USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdMembersGet`;
DELIMITER $$
CREATE PROCEDURE `HouseholdMembersGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE ismember INT DEFAULT 0;

    SELECT COUNT(*) INTO ismember FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _UserID;
    IF ismember = 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- DisplayName wins over the account name: a household calls someone "Mum"
    -- without that changing anything on Users.
    SELECT
        hm.`UserID`,
        hm.`Role`,
        hm.`Colour`,
        hm.`JoinedAt`,
        IFNULL(NULLIF(TRIM(hm.`DisplayName`), ''), TRIM(CONCAT(u.`Name`, ' ', u.`Surname`))) AS `DisplayName`,
        u.`Name`,
        u.`Surname`,
        u.`Email`,
        u.`ProfilePicture`
    FROM `HouseholdMembers` hm
    INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
    WHERE hm.`HouseholdID` = _HouseholdID
    ORDER BY hm.`Role` ASC, hm.`JoinedAt` ASC;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
