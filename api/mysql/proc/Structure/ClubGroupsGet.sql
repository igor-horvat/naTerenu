USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGroupsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubGroupsGet`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _SeasonID INT UNSIGNED         -- 0 = the current season
)
MyProc:BEGIN
    -- THE GROUPS OF A SEASON WITH THEIR COACHES AND HOW MANY MEMBERS ARE IN EACH NOW ("Grupe i
    -- sezone" in the console, "Grupe" in the app's "Klub" mode). The board sees every group of the
    -- season; A COACH AND A TEAM MANAGER SEE THEIR OWN (the groups their role covers), with the
    -- other coaches of those groups by name.
    -- Codes: 117001 no such club / no role there | 117019 no such season of this club.
    -- Sets: season { SeasonID, Name, StartDate, EndDate, IsCurrent } (no row when the club has no
    --       season yet), groups, coaches { GroupID, ClubRoleID, UserID, Name, Surname, Role, Kind },
    --       my { IsPresident, ..., CanEdit }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE myseason INT UNSIGNED DEFAULT IFNULL(_SeasonID, 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mytreas = 1 OR mysec = 1, 1, 0);
    IF myseason = 0 THEN
        SELECT s.`SeasonID` INTO myseason FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1 LIMIT 1;
        SET myseason = IFNULL(myseason, 0);
    ELSEIF NOT EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`SeasonID` = myseason AND s.`ClubID` = _ClubID) THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'season' AS _set, s.`SeasonID`, s.`Name`, s.`StartDate`, s.`EndDate`, s.`IsCurrent`
        FROM `Seasons` s WHERE s.`SeasonID` = myseason;
    SELECT 'groups' AS _set, g.`GroupID`, g.`GroupKey`, g.`SeasonID`, g.`SectionID`, sc.`Sport`, g.`Name`, g.`BornFrom`, g.`BornTo`,
        g.`PlaceID`, IFNULL(p.`Name`, '') AS `PlaceName`, g.`TakesNewMembers`, g.`Active`,
        (SELECT COUNT(*) FROM `MemberGroups` mg WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL) AS `MemberCount`,
        IF(EXISTS (SELECT 1 FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
                   WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL
                     AND m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18), 1, 0) AS `HasMinors`,
        IF(EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                   WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1), 1, 0) AS `IsMine`
        FROM `ClubGroups` g
        INNER JOIN `Sections` sc ON sc.`SectionID` = g.`SectionID`
        LEFT JOIN `Places` p ON p.`PlaceID` = g.`PlaceID`
        WHERE g.`ClubID` = _ClubID AND g.`SeasonID` = myseason
          AND (myboard = 1 OR (g.`Active` = 1 AND EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                      WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1)))
        ORDER BY g.`Active` DESC, sc.`Sport`, g.`BornFrom` DESC, g.`Name`;
    SELECT 'coaches' AS _set, gc.`GroupID`, gc.`ClubRoleID`, r.`UserID`, u.`Name`, u.`Surname`, r.`Role`, gc.`Kind`
        FROM `GroupCoaches` gc
        INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`Active` = 1
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE g.`ClubID` = _ClubID AND g.`SeasonID` = myseason
          AND (myboard = 1 OR EXISTS (SELECT 1 FROM `GroupCoaches` o INNER JOIN `ClubRoles` ro ON ro.`ClubRoleID` = o.`ClubRoleID`
                                      WHERE o.`GroupID` = g.`GroupID` AND ro.`UserID` = _UserID AND ro.`Active` = 1))
        ORDER BY gc.`GroupID`, FIELD(gc.`Kind`, 'main', 'assistant'), FIELD(r.`Role`, 'coach', 'team_manager'), u.`Surname`, u.`Name`;
    SELECT 'my' AS _set, mypres AS `IsPresident`, mytreas AS `IsTreasurer`, mysec AS `IsSecretary`,
        mycoach AS `IsCoach`, mymgr AS `IsTeamManager`, IF(mypres = 1 OR mysec = 1, 1, 0) AS `CanEdit`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
