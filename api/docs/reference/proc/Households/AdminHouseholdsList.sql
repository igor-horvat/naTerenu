USE `weAndMe`;
DROP PROCEDURE IF EXISTS `AdminHouseholdsList`;
DELIMITER $$
CREATE PROCEDURE `AdminHouseholdsList`(
    IN _ActorUserID INT UNSIGNED,
    -- '' = all; otherwise matched against the family's name, its code and the owner.
    IN _Query  VARCHAR(100),
    IN _Limit  INT UNSIGNED,
    IN _Offset INT UNSIGNED
)
MyProc:BEGIN
    -- The console's households page (Phase A leftover, 2026-10-12). Staff only (115202).
    -- Each family with its owner, the owner's plan (it decides the size limit) and head
    -- count, newest first. Deleted families are included and flagged.
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myq VARCHAR(102) DEFAULT '';
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;
    SET myq = CONCAT('%', TRIM(IFNULL(_Query, '')), '%');

    SELECT 'rows' AS _set, h.`HouseholdID`, h.`Name`, h.`InviteCode`, h.`IsDeleted`, h.`DateLC`,
           h.`OwnerUserID`, u.`Email` AS `OwnerEmail`,
           TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, ''))) AS `OwnerName`,
           IFNULL(p.`PlanName`, '') AS `OwnerPlan`, p.`MaxMembers`,
           (SELECT COUNT(*) FROM `HouseholdMembers` m WHERE m.`HouseholdID` = h.`HouseholdID`) AS `MemberCount`,
           (SELECT COUNT(*) FROM `HouseholdJoinRequests` r WHERE r.`HouseholdID` = h.`HouseholdID` AND r.`Status` = 'pending') AS `PendingJoins`
        FROM `Households` h
        LEFT JOIN `Users` u ON u.`UserID` = h.`OwnerUserID`
        LEFT JOIN `UserSubscription` s ON s.`UserID` = h.`OwnerUserID`
        LEFT JOIN `Plans` p ON p.`PlanID` = s.`PlanID`
        WHERE TRIM(IFNULL(_Query, '')) = ''
           OR h.`Name` LIKE myq OR h.`InviteCode` LIKE myq OR u.`Email` LIKE myq
        ORDER BY h.`HouseholdID` DESC
        LIMIT _Limit OFFSET _Offset;

    SELECT 'total' AS _set, COUNT(*) AS `TotalCount`
        FROM `Households` h
        LEFT JOIN `Users` u ON u.`UserID` = h.`OwnerUserID`
        WHERE TRIM(IFNULL(_Query, '')) = ''
           OR h.`Name` LIKE myq OR h.`InviteCode` LIKE myq OR u.`Email` LIKE myq;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
