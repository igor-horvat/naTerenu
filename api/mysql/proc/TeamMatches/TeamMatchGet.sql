USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchGet`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchGet`(
    IN _UserID      INT UNSIGNED,
    IN _EventID     INT UNSIGNED,    -- the match's event and occurrence, or 0 with _TeamMatchID (an alert's RefID)
    IN _OccurDate   DATE,
    IN _TeamMatchID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE TEAM MATCH (PLAN §4.24; task 79) as the caller may see it (TeamMatchAccessGet: 118191 403 | 117707 | 118192). A match of the
    -- calendar with no row yet answers its defaults (TeamMatchID 0, the sport's periods).
    --   THE STAFF see everything as it is made; THE FAMILIES (own, full, helper of a member on the list or in the squad) the squad once
    --   it was sent (SquadSentAt), its positions, numbers and starters once the lineup is shown (LineupShow: now | from the meet time |
    --   from the start | once the match is live), the taps and the score live.
    --   A YOUNG PLAYER'S GOALS (under Clubs.MatchStatsMinAge on the day, or no birth date): the member is hidden from a tap (MemberID
    --   NULL, Hidden 1) for anyone but the staff and the player's own adults -- the team's score stays (PLAN §9 question 31).
    -- Sets: my { Staff, Picker, Scorer, IsScorer, Mine }, match {...}, players [...], candidates (a picker's: the occurrence's list with
    -- the RSVP), events [...].
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch INT UNSIGNED DEFAULT 0;
    DECLARE mystaff, mypicker, myscorer, mysent, myshown, mylimit TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mystart DATETIME DEFAULT NULL;
    DECLARE mymeet SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE mynowlocal DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchGet: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    IF IFNULL(_TeamMatchID, 0) > 0 THEN
        SELECT tm.`EventID`, tm.`OccurDate` INTO _EventID, _OccurDate FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = _TeamMatchID LIMIT 1;
    END IF;
    CALL `TeamMatchAccessGet`(_UserID, IFNULL(_EventID, 0), _OccurDate, mycode, myclub, mysport, mystaff, mypicker, myscorer);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccMembersFill`();
    CALL `EventMyMembersFill`(_UserID);
    CALL `TeamMatchSportFill`(mysport);
    SET mymatch = IFNULL((SELECT tm.`TeamMatchID` FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate), 0);
    SET mylimit = IFNULL((SELECT c.`MatchStatsMinAge` FROM `Clubs` c WHERE c.`ClubID` = myclub), 12);
    SELECT o.`StartLocal` INTO mystart FROM `tmpEventOcc` o LIMIT 1;
    SELECT e.`MeetMinutes` INTO mymeet FROM `Events` e WHERE e.`EventID` = _EventID;
    SET mysent = IF(mystaff = 1 OR EXISTS (SELECT 1 FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch AND tm.`SquadSentAt` IS NOT NULL), 1, 0);
    SET myshown = IF(mystaff = 1 OR EXISTS (
        SELECT 1 FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch AND tm.`SquadSentAt` IS NOT NULL
          AND (tm.`Status` <> 'planned' OR tm.`LineupShow` = 'now'
               OR (tm.`LineupShow` = 'meet' AND mynowlocal >= mystart - INTERVAL IFNULL(mymeet, 0) MINUTE)
               OR (tm.`LineupShow` = 'start' AND mynowlocal >= mystart))), 1, 0);
    SELECT 'my' AS _set, mystaff AS `Staff`, mypicker AS `Picker`, myscorer AS `Scorer`,
        IF(EXISTS (SELECT 1 FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch AND tm.`ScorerUserID` = _UserID), 1, 0) AS `IsScorer`,
        (SELECT COUNT(*) FROM `tmpMyMembers`) AS `Mine`;
    SELECT 'match' AS _set, IFNULL(tm.`TeamMatchID`, 0) AS `TeamMatchID`, e.`EventID`, o.`OccurDate`, e.`ClubID`, c.`ShortName` AS `ClubName`,
        mysport AS `SportCode`, e.`Title`, e.`Opponent`, IFNULL(tm.`Venue`, 'home') AS `Venue`, IFNULL(tm.`Competition`, '') AS `Competition`,
        IFNULL(tm.`Periods`, s.`Periods`) AS `Periods`, IFNULL(tm.`PeriodMinutes`, s.`PeriodMinutes`) AS `PeriodMinutes`,
        IFNULL(tm.`Status`, 'planned') AS `Status`, tm.`OurScore`, tm.`TheirScore`, IFNULL(tm.`ScoreText`, '') AS `ScoreText`,
        IFNULL(tm.`ScoreSource`, '') AS `ScoreSource`, DATE_FORMAT(tm.`SquadSentAt`, '%Y-%m-%dT%H:%i:%sZ') AS `SquadSentAt`,
        IFNULL(tm.`LineupShow`, 'manual') AS `LineupShow`, myshown AS `LineupVisible`, mysent AS `SquadVisible`,
        IF(mystaff = 1, IFNULL(tm.`ScorerName`, ''), '') AS `ScorerName`,
        DATE_FORMAT(tm.`StartedAt`, '%Y-%m-%dT%H:%i:%s.%fZ') AS `StartedAt`, DATE_FORMAT(tm.`FinishedAt`, '%Y-%m-%dT%H:%i:%s.%fZ') AS `FinishedAt`,
        DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(o.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
        e.`MeetMinutes`, IFNULL(p.`Name`, o.`PlaceText`) AS `Place`, o.`Cancelled`, o.`CancelReason`, e.`RsvpOn`,
        mylimit AS `StatsMinAge`, IF(DATE(o.`StartLocal`) <= DATE(mynowlocal), 1, 0) AS `DayCome`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ' + ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = e.`EventID`) AS `Groups`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
        LEFT JOIN `Places` p ON p.`PlaceID` = o.`PlaceID`
        LEFT JOIN `TeamMatches` tm ON tm.`TeamMatchID` = mymatch
        CROSS JOIN (SELECT `Periods`, `PeriodMinutes` FROM `tmpMatchSports` LIMIT 1) s
        LIMIT 1;
    SELECT 'players' AS _set, tp.`MemberID`, m.`Name`, m.`Surname`,
        IF(myshown = 1, tp.`Starter`, 0) AS `Starter`, IF(myshown = 1, tp.`Position`, '') AS `Position`,
        IF(myshown = 1, tp.`ShirtNo`, NULL) AS `ShirtNo`, IF(myshown = 1, tp.`Captain`, 0) AS `Captain`,
        IF(m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, _OccurDate) < mylimit, 1, 0) AS `Young`,
        IF(my.`MemberID` IS NULL, 0, 1) AS `Mine`, IF(mystaff = 1 AND tp.`ToldAt` IS NOT NULL, 1, 0) AS `Told`
        FROM `TeamMatchPlayers` tp
        INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
        LEFT JOIN `tmpMyMembers` my ON my.`MemberID` = tp.`MemberID`
        WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called' AND mysent = 1
        ORDER BY IF(myshown = 1, 1 - tp.`Starter`, 0), m.`Surname`, m.`Name`;
    SELECT 'candidates' AS _set, om.`MemberID`, m.`Name`, m.`Surname`, g.`Name` AS `GroupName`, r.`Answer`,
        IF(tp.`MemberID` IS NULL, 0, 1) AS `InSquad`
        FROM `tmpOccMembers` om
        INNER JOIN `ClubMembers` m ON m.`MemberID` = om.`MemberID`
        INNER JOIN `ClubGroups` g ON g.`GroupID` = om.`GroupID`
        LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`
        LEFT JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = mymatch AND tp.`MemberID` = om.`MemberID` AND tp.`Status` = 'called'
        WHERE mypicker = 1
        ORDER BY m.`Surname`, m.`Name`;
    SELECT 'events' AS _set, x.`TeamMatchEventID`, x.`ClientID`, x.`Kind`, x.`Side`, x.`Period`, x.`Minute`,
        IF(mystaff = 1 OR my.`MemberID` IS NOT NULL OR x.`Kind` NOT IN ('goal', 'point') OR m.`MemberID` IS NULL
           OR NOT (m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, _OccurDate) < mylimit), x.`MemberID`, NULL) AS `MemberID`,
        IF(mystaff = 1 OR my.`MemberID` IS NOT NULL OR x.`Kind` NOT IN ('goal', 'point') OR m.`MemberID` IS NULL
           OR NOT (m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, _OccurDate) < mylimit), 0, 1) AS `Hidden`,
        x.`InMemberID`, x.`Points`, x.`OwnGoal`, x.`UndoesClientID`, x.`Undone`,
        DATE_FORMAT(x.`TappedAt`, '%Y-%m-%dT%H:%i:%s.%fZ') AS `TappedAt`, IF(mystaff = 1, x.`ByName`, '') AS `ByName`
        FROM `TeamMatchEvents` x
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = x.`MemberID`
        LEFT JOIN `tmpMyMembers` my ON my.`MemberID` = x.`MemberID`
        WHERE x.`TeamMatchID` = mymatch
        ORDER BY x.`TappedAt`, x.`TeamMatchEventID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
