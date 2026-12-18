USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementOptions`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementOptions`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE AUDIENCE PICKER (task 19): what the caller may pick before writing -- the same rule as ClubAnnouncementWriteCheck
    -- (117001 / 117851): the president and the secretary every scope, every section, every current group, and the board as
    -- an audience; a coach / team manager only 'groups', only THEIR current groups, never the board.
    -- Sets: access { Role, Scopes 'club,sections,groups' | 'groups', MayBoard, ClubStatus, CanSend (active) },
    --       sections [{ SectionID, Sport }], groups [{ GroupID, Name, SectionID, Members }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myany, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myany);
    IF myfound = 0 OR myany = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF (mypres + mysec + mycoach + mymgr) = 0 THEN
        SELECT 117851 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres + mysec > 0, 1, 0);
    SELECT 'access' AS _set, IF(mypres = 1, 'president', IF(mysec = 1, 'secretary', IF(mycoach = 1, 'coach', 'team_manager'))) AS `Role`,
           IF(myboard = 1, 'club,sections,groups', 'groups') AS `Scopes`, myboard AS `MayBoard`, mystatus AS `ClubStatus`,
           IF(mystatus = 'active', 1, 0) AS `CanSend`;
    SELECT 'sections' AS _set, s.`SectionID`, s.`Sport`
        FROM `Sections` s WHERE s.`ClubID` = _ClubID AND s.`Active` = 1 AND myboard = 1 ORDER BY s.`Sport`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, g.`SectionID`,
           (SELECT COUNT(DISTINCT mg.`MemberID`) FROM `MemberGroups` mg
              INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
              WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL) AS `Members`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` AND se.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
          AND (myboard = 1 OR EXISTS (SELECT 1 FROM `GroupCoaches` gc
                                      INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`UserID` = _UserID AND r.`Active` = 1
                                          AND r.`ClubID` = _ClubID AND r.`Role` IN ('coach', 'team_manager')
                                      WHERE gc.`GroupID` = g.`GroupID`))
        ORDER BY g.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
