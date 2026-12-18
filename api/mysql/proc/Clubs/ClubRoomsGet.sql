USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRoomsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubRoomsGet`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- The realtime rooms of a socket (common/realtime): the clubs where the person has an
    -- active club role, closed clubs left out. Read once at connect; a role given or taken
    -- later joins / leaves through the user's own room (ClubsNotifyService).
    -- Sets: rooms (ClubID).
    SELECT DISTINCT 'rooms' AS _set, r.`ClubID`
        FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
        WHERE r.`UserID` = _UserID AND r.`Active` = 1 AND c.`Status` <> 'closed';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
