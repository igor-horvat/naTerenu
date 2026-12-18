USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdInvitesGet`;
DELIMITER $$
CREATE PROCEDURE `HouseholdInvitesGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE actorrole INT DEFAULT -1;

    SELECT `Role` INTO actorrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _ActorUserID LIMIT 1;
    IF actorrole < 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF actorrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- Lazily retire whatever ran out, so the list the owner sees and the slots the
    -- MaxMembers check counts never disagree.
    UPDATE `HouseholdInvites`
        SET `Status` = 'expired'
        WHERE `HouseholdID` = _HouseholdID AND `Status` = 'pending' AND `ExpiresAt` <= NOW();

    SELECT
        i.`InviteID`, i.`Email`, i.`Role`, i.`Status`, i.`ExpiresAt`, i.`DateLC`,
        TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `InvitedByName`
    FROM `HouseholdInvites` i
    INNER JOIN `Users` u ON u.`UserID` = i.`InvitedBy`
    WHERE i.`HouseholdID` = _HouseholdID AND i.`Status` = 'pending'
    ORDER BY i.`DateLC` DESC;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
