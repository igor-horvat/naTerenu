USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTeamMatchesList`;
DELIMITER $$
CREATE PROCEDURE `ClubTeamMatchesList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,     -- 0 = every group
    IN _From    DATE,             -- Zagreb's days (at most 400 days)
    IN _To      DATE
)
MyProc:BEGIN
    -- THE CLUB'S TEAM MATCHES (PLAN §4.24; task 79): every occurrence of a match event of a team sport's group in the window, with its
    -- match's state and result where it has a row. The club's staff (any role: 117001 else; the feature 'matches' on: 118192). Picker per
    -- row: the board, or a coach of one of its groups. Sets: my { Board, StatsMinAge, ClubName }, groups [{ GroupID, Name, SeasonID,
    -- SportCode, Mine }], matches [...].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfc INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'matches', myfc);
    IF myfc <> 0 THEN
        SELECT 118192 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 400 THEN
        SELECT 118210 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccurrencesFill`(_ClubID, 0, _From, _To);
    DELETE o FROM `tmpEventOcc` o INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        WHERE e.`Kind` <> 'match' OR o.`OccurDate` < _From OR o.`OccurDate` > _To
           OR NOT EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
                              INNER JOIN `Sections` s ON s.`SectionID` = g.`SectionID` INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
                          WHERE eg.`EventID` = o.`EventID` AND sp.`Kind` = 'team')
           OR (IFNULL(_GroupID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `EventGroups` eg WHERE eg.`EventID` = o.`EventID` AND eg.`GroupID` = _GroupID));
    SELECT 'my' AS _set, IF(mypres = 1 OR mysec = 1, 1, 0) AS `Board`, c.`MatchStatsMinAge` AS `StatsMinAge`, c.`ShortName` AS `ClubName`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, g.`SeasonID`, sp.`Code` AS `SportCode`,
        IF(mypres = 1 OR mysec = 1 OR EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')), 1, 0) AS `Mine`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` AND se.`IsCurrent` = 1
        INNER JOIN `Sections` s ON s.`SectionID` = g.`SectionID`
        INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID` AND sp.`Kind` = 'team'
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
        ORDER BY g.`Name`;
    SELECT 'matches' AS _set, o.`EventID`, o.`OccurDate`, e.`Title`, e.`Opponent`, DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`,
        o.`Cancelled`, IFNULL(p.`Name`, o.`PlaceText`) AS `Place`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ' + ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = e.`EventID`), '') AS `Groups`,
        IFNULL(tm.`TeamMatchID`, 0) AS `TeamMatchID`, IFNULL(tm.`Venue`, 'home') AS `Venue`, IFNULL(tm.`Competition`, '') AS `Competition`,
        IFNULL(tm.`Status`, 'planned') AS `Status`, tm.`OurScore`, tm.`TheirScore`, IFNULL(tm.`ScoreText`, '') AS `ScoreText`,
        IFNULL(tm.`ScoreSource`, '') AS `ScoreSource`, IFNULL(tm.`Source`, 'app') AS `Source`, IF(tm.`SquadSentAt` IS NULL, 0, 1) AS `Called`,
        (SELECT COUNT(*) FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = tm.`TeamMatchID` AND tp.`Status` = 'called') AS `Squad`,
        IF(mypres = 1 OR mysec = 1 OR EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE eg.`EventID` = e.`EventID` AND r.`UserID` = _UserID AND r.`Active` = 1 AND r.`Role` = 'coach'), 1, 0) AS `Picker`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        LEFT JOIN `Places` p ON p.`PlaceID` = o.`PlaceID`
        LEFT JOIN `TeamMatches` tm ON tm.`EventID` = o.`EventID` AND tm.`OccurDate` = o.`OccurDate`
        ORDER BY o.`StartLocal`, o.`EventID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
