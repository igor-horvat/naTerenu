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
    -- TASK 69 (PLAN §4.17): the sports and the features of every club of mine -- a club role's, and a member record's
    -- (own, or a child's through an active guardian link; the club active or paused, as MembersMine) -- so the app's
    -- menus (KLUB_MENU, MOJE_MENU's `feature`) and Moji klubovi follow them. Only the OFFERED features are sent.
    -- Sets: clubs (ClubID, ShortName, LegalName, Slug, City, Status, HasLogo, Roles 'coach,treasurer',
    --       IsActive), roles (ClubRoleID, ClubID, Role, GroupIDs '3,5'), settings { ActiveClubID },
    --       sports (ClubID, SportID, Code, Kind, NameHr, NameEn, Name: the section's name), features (ClubID, Feature,
    --       Task, Enabled, IsOn), readOnly (task 84: ClubID, Feature: what is outside the club's plan now, so nothing new is entered there;
    --       no row while beta_all_free is on. It never says why, and nothing about a price).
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
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpFeatureClubs` (`ClubID`)
        SELECT r.`ClubID` FROM `ClubRoles` r WHERE r.`UserID` = _UserID AND r.`Active` = 1;
    INSERT IGNORE INTO `tmpFeatureClubs` (`ClubID`)
        SELECT m.`ClubID` FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN (
            SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = _UserID
            UNION ALL
            SELECT g.`ChildPersonID` FROM `Guardians` g WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
        ) x ON x.`PersonID` = m.`PersonID`
        WHERE IFNULL(_UserID, 0) > 0;
    SELECT 'sports' AS _set, s.`ClubID`, sp.`SportID`, sp.`Code`, sp.`Kind`, sp.`NameHr`, sp.`NameEn`, s.`Sport` AS `Name`
        FROM `tmpFeatureClubs` t
        INNER JOIN `Sections` s ON s.`ClubID` = t.`ClubID` AND s.`Active` = 1
        INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
        ORDER BY s.`ClubID`, sp.`SortOrder`, s.`Sport`;
    CALL `ClubFeaturesFill`();
    SELECT 'features' AS _set, f.`ClubID`, f.`Feature`, f.`Task`, f.`Enabled`, f.`IsOn`
        FROM `tmpClubFeatures` f WHERE f.`Offered` = 1 ORDER BY f.`ClubID`, f.`SortOrder`;
    DROP TEMPORARY TABLE IF EXISTS `tmpClubFeatures`;
    SELECT 'readOnly' AS _set, v.`ClubID`, pf.`Feature` FROM `tmpFeatureClubs` t
        INNER JOIN `ClubCover` v ON v.`ClubID` = t.`ClubID`
        INNER JOIN `PlanFeatures` pf ON (pf.`Need` = 'uprava' AND v.`EffPlanID` < 2) OR (pf.`Need` = 'tereni' AND v.`EffCourts` = 0)
        ORDER BY v.`ClubID`, pf.`SortOrder`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
