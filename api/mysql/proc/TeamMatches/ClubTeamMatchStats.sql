USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTeamMatchStats`;
DELIMITER $$
CREATE PROCEDURE `ClubTeamMatchStats`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED      -- one team: its season's matches
)
MyProc:BEGIN
    -- A TEAM'S SEASON FOR THE COACH (PLAN §4.24 step 5 and 7; task 79): what its matches were made of -- the matches of the group's
    -- events in its season, their squads with the starters, the taps that count -- for teamMatchRules.ts seasonLines to add up
    -- (appearances, minutes, goals, cards per player). The board, or a coach / team manager of the group (else 118212, 403). The age
    -- limit's flag per player (Young: under it today, or no birth date): the app and the CSV rank nobody under it. Read only.
    -- Sets: group { GroupID, Name, SeasonName, From, To, SportCode, StatsMinAge, ClubName }, matches, players, taps, members.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfc INT DEFAULT 0;
    DECLARE myfrom, myto DATE DEFAULT NULL;
    DECLARE mylimit TINYINT UNSIGNED DEFAULT 12;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 118212 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'matches', myfc);
    IF myfc <> 0 THEN
        SELECT 118192 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT se.`StartDate`, se.`EndDate`, sp.`Code` INTO myfrom, myto, mysport
        FROM `ClubGroups` g INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID`
        INNER JOIN `Sections` s ON s.`SectionID` = g.`SectionID` INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID` AND sp.`Kind` = 'team'
        WHERE g.`GroupID` = IFNULL(_GroupID, 0) AND g.`ClubID` = _ClubID;
    IF myfrom IS NULL THEN
        SELECT 118213 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 AND NOT EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE gc.`GroupID` = _GroupID AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')) THEN
        SELECT 118212 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylimit = IFNULL((SELECT c.`MatchStatsMinAge` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), 12);
    DROP TEMPORARY TABLE IF EXISTS `tmpStatMatches`;
    CREATE TEMPORARY TABLE `tmpStatMatches` (`TeamMatchID` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`TeamMatchID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpStatMatches` (`TeamMatchID`)
        SELECT tm.`TeamMatchID` FROM `TeamMatches` tm
            INNER JOIN `EventGroups` eg ON eg.`EventID` = tm.`EventID` AND eg.`GroupID` = _GroupID
            INNER JOIN `Events` e ON e.`EventID` = tm.`EventID` AND e.`DeletedAt` IS NULL
            WHERE tm.`ClubID` = _ClubID AND tm.`OccurDate` BETWEEN myfrom AND myto;
    SELECT 'group' AS _set, g.`GroupID`, g.`Name`, se.`Name` AS `SeasonName`, DATE_FORMAT(myfrom, '%Y-%m-%d') AS `From`, DATE_FORMAT(myto, '%Y-%m-%d') AS `To`,
        mysport AS `SportCode`, mylimit AS `StatsMinAge`, c.`ShortName` AS `ClubName`
        FROM `ClubGroups` g INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` INNER JOIN `Clubs` c ON c.`ClubID` = g.`ClubID`
        WHERE g.`GroupID` = _GroupID;
    SELECT 'matches' AS _set, tm.`TeamMatchID`, tm.`EventID`, tm.`OccurDate`, e.`Opponent`, tm.`Venue`, tm.`Competition`, tm.`Status`,
        tm.`OurScore`, tm.`TheirScore`, tm.`ScoreText`, tm.`SportCode`, tm.`Periods`, tm.`PeriodMinutes`,
        IF(EXISTS (SELECT 1 FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = tm.`TeamMatchID`), 1, 0) AS `HasTaps`,
        IF(EXISTS (SELECT 1 FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = tm.`TeamMatchID` AND tp.`Starter` = 1 AND tp.`Status` = 'called'), 1, 0) AS `HasLineup`
        FROM `tmpStatMatches` t INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = t.`TeamMatchID` INNER JOIN `Events` e ON e.`EventID` = tm.`EventID`
        ORDER BY tm.`OccurDate`, tm.`TeamMatchID`;
    SELECT 'players' AS _set, tp.`TeamMatchID`, tp.`MemberID`, tp.`Starter`
        FROM `tmpStatMatches` t INNER JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = t.`TeamMatchID` AND tp.`Status` = 'called';
    SELECT 'taps' AS _set, x.`TeamMatchID`, x.`ClientID`, x.`Kind`, x.`Side`, x.`Period`, x.`Minute`, x.`MemberID`, x.`InMemberID`, x.`Points`, x.`OwnGoal`,
        x.`Undone`, DATE_FORMAT(x.`TappedAt`, '%Y-%m-%dT%H:%i:%s.%fZ') AS `TappedAt`
        FROM `tmpStatMatches` t INNER JOIN `TeamMatchEvents` x ON x.`TeamMatchID` = t.`TeamMatchID`
        WHERE x.`Kind` <> 'undo' AND x.`Undone` = 0
        ORDER BY x.`TeamMatchID`, x.`TappedAt`, x.`TeamMatchEventID`;
    SELECT 'members' AS _set, m.`MemberID`, m.`Name`, m.`Surname`,
        IF(m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < mylimit, 1, 0) AS `Young`
        FROM `ClubMembers` m
        WHERE m.`MemberID` IN (SELECT tp.`MemberID` FROM `TeamMatchPlayers` tp INNER JOIN `tmpStatMatches` t ON t.`TeamMatchID` = tp.`TeamMatchID` WHERE tp.`Status` = 'called')
        ORDER BY m.`Surname`, m.`Name`;
    DROP TEMPORARY TABLE IF EXISTS `tmpStatMatches`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
