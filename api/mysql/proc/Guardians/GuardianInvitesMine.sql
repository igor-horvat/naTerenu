USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianInvitesMine`;
DELIMITER $$
CREATE PROCEDURE `GuardianInvitesMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- The guardian invitations waiting for the caller: pending, unexpired, sent to the
    -- caller's VERIFIED e-mail. What the invitee needs to decide: who invites (name only),
    -- for which children (first names and the year of birth), as what.
    -- Sets: received (InviteID, Kind, Relation, Level, InviterName, Children, ExpiresAt).
    SELECT 'received' AS _set, gi.`InviteID`, gi.`Kind`, gi.`Relation`, gi.`Level`,
        (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = gi.`InvitedByUserID`) AS `InviterName`,
        (SELECT GROUP_CONCAT(p.`Name` ORDER BY p.`BirthDate`, p.`PersonID` SEPARATOR ', ')
            FROM `GuardianInviteChildren` gc INNER JOIN `Persons` p ON p.`PersonID` = gc.`ChildPersonID`
            WHERE gc.`InviteID` = gi.`InviteID`) AS `Children`,
        gi.`ExpiresAt`
        FROM `GuardianInvites` gi
        INNER JOIN `Users` me ON me.`UserID` = _UserID AND me.`Activity` = 1 AND me.`DeletedAt` IS NULL
        WHERE gi.`Email` = LOWER(me.`Email`) AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW()
        ORDER BY gi.`InviteID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
