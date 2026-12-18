USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonMemberNameSync`;
DELIMITER $$
CREATE PROCEDURE `PersonMemberNameSync`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. A member's People.Name is the family's name for them -- DisplayName, else
    -- "Name Surname", the HouseholdMembersGet rule -- in every family they are in.
    -- Called after anything that changes one of those: HouseholdMemberUpdate,
    -- UserUpdateProfile, UserUpdateSettings. Every reader then prints People.Name.
    --
    -- A helper: no exit code, no result set.
    UPDATE `People` p
    INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = p.`HouseholdID` AND hm.`UserID` = p.`UserID`
    INNER JOIN `Users` u ON u.`UserID` = p.`UserID`
    SET p.`Name` = LEFT(IFNULL(NULLIF(TRIM(hm.`DisplayName`), ''),
                               TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, '')))), 100)
    WHERE p.`UserID` = _UserID;
END $$
DELIMITER ;
