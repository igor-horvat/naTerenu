USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdGetForUser`;
DELIMITER $$
CREATE PROCEDURE `HouseholdGetForUser`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    -- Every household the user belongs to, with their own role and the head count.
    -- Empty result is a normal answer, not an error: a user who has never opened the
    -- feature has no household, and the app offers to create one.
    SELECT
        h.`HouseholdID`,
        h.`OwnerUserID`,
        h.`Name`,
        h.`InviteCode`,
        h.`DateLC`,
        hm.`Role`        AS `MyRole`,
        hm.`Colour`      AS `MyColour`,
        hm.`DisplayName` AS `MyDisplayName`,
        (SELECT COUNT(*) FROM `HouseholdMembers` m WHERE m.`HouseholdID` = h.`HouseholdID`) AS `MemberCount`,
        IF(us.`ActiveHouseholdID` = h.`HouseholdID`, 1, 0) AS `IsActive`
    FROM `HouseholdMembers` hm
    INNER JOIN `Households` h ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
    LEFT JOIN `UserSettings` us ON us.`UserID` = _UserID
    WHERE hm.`UserID` = _UserID
    ORDER BY hm.`JoinedAt` ASC;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
