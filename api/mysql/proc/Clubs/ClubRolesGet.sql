USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRolesGet`;
DELIMITER $$
CREATE PROCEDURE `ClubRolesGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- The club's people with a role, and the pending invitations: for the BOARD (president,
    -- treasurer, secretary). A coach or a team manager gets 117002: the staff list with its
    -- e-mails is the board's (PLAN §5.12: the API does not send what the screen does not show).
    -- Codes: 117001 | 117002.
    -- Sets: roles (ClubRoleID, UserID, Name, Surname, Email, Role, GroupIDs, FromDate),
    --       invites (InviteID, Email, Name, Role, GroupIDs, ExpiresAt, InviterName).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'roles' AS _set, r.`ClubRoleID`, r.`UserID`, u.`Name`, u.`Surname`, u.`Email`, r.`Role`,
        IFNULL((SELECT GROUP_CONCAT(gc.`GroupID` ORDER BY gc.`GroupID` SEPARATOR ',')
                FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
                WHERE gc.`ClubRoleID` = r.`ClubRoleID` AND s.`IsCurrent` = 1), '') AS `GroupIDs`,
        r.`FromDate`
        FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1
        ORDER BY FIELD(r.`Role`, 'president', 'treasurer', 'secretary', 'coach', 'team_manager'), u.`Surname`, u.`Name`;
    SELECT 'invites' AS _set, i.`InviteID`, i.`Email`, i.`Name`, i.`Role`, i.`GroupIDs`, i.`ExpiresAt`,
        (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = i.`InvitedByUserID`) AS `InviterName`
        FROM `Invites` i
        WHERE i.`ClubID` = _ClubID AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW()
        ORDER BY i.`InviteID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
