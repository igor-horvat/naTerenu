USE `weAndMe`;
DROP PROCEDURE IF EXISTS `AdminHouseholdMembersGet`;
DELIMITER $$
CREATE PROCEDURE `AdminHouseholdMembersGet`(
    IN _ActorUserID INT UNSIGNED,
    IN _HouseholdID INT UNSIGNED
)
MyProc:BEGIN
    -- One family's members, pending invitations and join requests, for the console.
    -- Staff only (115202).
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT 'members' AS _set, m.`UserID`, m.`Role`, m.`JoinedAt`,
           IFNULL(NULLIF(m.`DisplayName`, ''), u.`Name`) AS `DisplayName`, u.`Email`
        FROM `HouseholdMembers` m INNER JOIN `Users` u ON u.`UserID` = m.`UserID`
        WHERE m.`HouseholdID` = _HouseholdID
        ORDER BY m.`Role`, m.`JoinedAt`;
    SELECT 'invites' AS _set, i.`InviteID`, i.`Email`, i.`Role`, i.`Status`, i.`ExpiresAt`
        FROM `HouseholdInvites` i
        WHERE i.`HouseholdID` = _HouseholdID AND i.`Status` = 'pending'
        ORDER BY i.`InviteID` DESC;
    SELECT 'joins' AS _set, r.`JoinRequestID`, r.`UserID`, u.`Email`, r.`Status`, r.`CreatedAt`
        FROM `HouseholdJoinRequests` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE r.`HouseholdID` = _HouseholdID
        ORDER BY r.`JoinRequestID` DESC;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
