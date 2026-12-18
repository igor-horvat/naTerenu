USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubsMine`;
DELIMITER $$
CREATE PROCEDURE `ClubsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- The clubs where the caller has a CLUB ROLE, with the roles and, for a coach or a team
    -- manager, the groups; and the active club of "Klub" mode (PLAN §2.3). A stale
    -- ActiveClubID (the role is gone, the club closed) reads as none -- this is the re-check
    -- 33_UserSettings.sql promises. Clubs where the caller is only a parent come from the
    -- member records (task 08), not from here.
    -- Sets: clubs (ClubID, ShortName, LegalName, Slug, City, Status, HasLogo, Roles 'coach,treasurer',
    --       IsActive), roles (ClubRoleID, ClubID, Role, GroupIDs '3,5'), settings { ActiveClubID }.
    DECLARE myactive INT UNSIGNED DEFAULT NULL;
    SELECT s.`ActiveClubID` INTO myactive FROM `UserSettings` s WHERE s.`UserID` = _UserID LIMIT 1;
    IF myactive IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
        WHERE r.`UserID` = _UserID AND r.`ClubID` = myactive AND r.`Active` = 1 AND c.`Status` <> 'closed') THEN
        SET myactive = NULL;
    END IF;
    SELECT 'clubs' AS _set, c.`ClubID`, c.`ShortName`, c.`LegalName`, c.`Slug`, c.`City`, c.`Status`,
        IF(c.`LogoS3Key` IS NULL, 0, 1) AS `HasLogo`,
        GROUP_CONCAT(r.`Role` ORDER BY r.`Role` SEPARATOR ',') AS `Roles`,
        IF(c.`ClubID` <=> myactive, 1, 0) AS `IsActive`
        FROM `ClubRoles` r
        INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
        WHERE r.`UserID` = _UserID AND r.`Active` = 1
        GROUP BY c.`ClubID`
        ORDER BY c.`ShortName`, c.`ClubID`;
    SELECT 'roles' AS _set, r.`ClubRoleID`, r.`ClubID`, r.`Role`,
        IFNULL((SELECT GROUP_CONCAT(gc.`GroupID` ORDER BY gc.`GroupID` SEPARATOR ',')
                FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
                WHERE gc.`ClubRoleID` = r.`ClubRoleID` AND s.`IsCurrent` = 1), '') AS `GroupIDs`
        FROM `ClubRoles` r
        WHERE r.`UserID` = _UserID AND r.`Active` = 1
        ORDER BY r.`ClubID`, r.`Role`;
    SELECT 'settings' AS _set, myactive AS `ActiveClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
