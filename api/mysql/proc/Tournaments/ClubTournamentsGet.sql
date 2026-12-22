USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTournamentsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTournamentsGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- TURNIRI FOR THE CLUB (PLAN §4.21 steps 1-6; task 74): srv's Turniri and the app's Klub › Turniri. WHO: any club role reads (117001
    -- not the club's, 117002 no role); THE PRESIDENT AND THE SECRETARY run a tournament (my.CanEdit); the board or a coach enter a
    -- result from the court side (my.Referee). The feature 'tournaments' on (118035-118037). Drafts too. With the club's racket sections
    -- (a tournament's sport), its current groups (who may enter), its ladders (seeds) and its courts (the order of play).
    -- Sets: my { CanEdit, Referee }, tournaments { TournamentID, Name, SectionID, Sport, StartDate, EndDate, MatchMinutes, Note, Status,
    --       Events, Entries, Disputes, Today }, sections { SectionID, Sport }, groups { GroupID, Name, SectionID },
    --       ladders { LadderID, Name, SectionID }, courts { PlaceID, Name }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'my' AS _set, IF(mypres = 1 OR mysec = 1, 1, 0) AS `CanEdit`, IF(mypres = 1 OR mysec = 1 OR mycoach = 1, 1, 0) AS `Referee`;
    SELECT 'tournaments' AS _set, t.`TournamentID`, t.`Name`, t.`SectionID`, s.`Sport`, DATE_FORMAT(t.`StartDate`, '%Y-%m-%d') AS `StartDate`,
           DATE_FORMAT(t.`EndDate`, '%Y-%m-%d') AS `EndDate`, t.`MatchMinutes`, t.`Note`, t.`Status`,
           (SELECT COUNT(*) FROM `TournamentEvents` e WHERE e.`TournamentID` = t.`TournamentID` AND e.`Status` <> 'cancelled') AS `Events`,
           (SELECT COUNT(*) FROM `TournamentEntries` en INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = en.`TournamentEventID`
              WHERE en.`TournamentID` = t.`TournamentID` AND en.`Status` = 'entered' AND e.`Status` <> 'cancelled') AS `Entries`,
           (SELECT COUNT(*) FROM `TournamentMatches` m INNER JOIN `MatchResults` r ON r.`ResultID` = m.`ResultID`
              WHERE m.`TournamentID` = t.`TournamentID` AND r.`Status` = 'disputed') AS `Disputes`,
           IF(mytoday BETWEEN t.`StartDate` AND t.`EndDate`, 1, 0) AS `Today`
        FROM `Tournaments` t INNER JOIN `Sections` s ON s.`SectionID` = t.`SectionID`
        WHERE t.`ClubID` = _ClubID
        ORDER BY t.`Status` IN ('finished', 'cancelled'), t.`StartDate` DESC, t.`TournamentID` DESC;
    SELECT 'sections' AS _set, s.`SectionID`, s.`Sport`
        FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
        WHERE s.`ClubID` = _ClubID AND s.`Active` = 1 AND sp.`Kind` = 'racket'
        ORDER BY s.`Sport`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, g.`SectionID`
        FROM `ClubGroups` g INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` AND se.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
        ORDER BY g.`Name`;
    SELECT 'ladders' AS _set, l.`LadderID`, l.`Name`, l.`SectionID`
        FROM `Ladders` l WHERE l.`ClubID` = _ClubID ORDER BY l.`Status` = 'open' DESC, l.`Name`;
    SELECT 'courts' AS _set, p.`PlaceID`, p.`Name`
        FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Kind` = 'court' AND p.`Active` = 1
        ORDER BY p.`Name`, p.`PlaceID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
