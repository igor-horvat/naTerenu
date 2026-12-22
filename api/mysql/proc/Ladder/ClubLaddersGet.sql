USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLaddersGet`;
DELIMITER $$
CREATE PROCEDURE `ClubLaddersGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- RANG-LISTE FOR THE CLUB (PLAN §4.20 steps 1, 4, 5; task 73): "Klub" › Rang-liste and the console's page. WHO: any club role
    -- reads (117001 not the club's, 117002 no role); THE PRESIDENT AND THE SECRETARY change a ladder, decide a dispute and move a
    -- player by hand (my.CanEdit). The feature 'ladder' on (118035-118037). The disputes waiting for the board; the club's racket
    -- sections (a ladder's sport) and its current groups (who may join).
    -- Sets: my { CanEdit, Staff }, ladders { LadderID, Name, SectionID, Sport, Status, JoinScope, RangeUp, AnswerDays, PlayDays,
    --       Unanswered, SafeDays, DropPlaces, DropDays, Players, Live, Disputes, GroupIDs }, disputes { ChallengeID, LadderID, LadderName,
    --       ChallengerName, ChallengedName, ScoreText, EnteredByName, DisputedByName, DisputeReason, DisputedAt },
    --       sections { SectionID, Sport }, groups { GroupID, Name, SectionID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'my' AS _set, IF(mypres = 1 OR mysec = 1, 1, 0) AS `CanEdit`, 1 AS `Staff`;
    SELECT 'ladders' AS _set, l.`LadderID`, l.`Name`, l.`SectionID`, s.`Sport`, l.`Status`, l.`JoinScope`, l.`RangeUp`, l.`AnswerDays`, l.`PlayDays`,
           l.`Unanswered`, l.`SafeDays`, l.`DropPlaces`, l.`DropDays`,
           (SELECT COUNT(*) FROM `LadderPlayers` p WHERE p.`LadderID` = l.`LadderID` AND p.`Position` IS NOT NULL) AS `Players`,
           (SELECT COUNT(*) FROM `LadderChallenges` c WHERE c.`LadderID` = l.`LadderID` AND c.`Live` = 1) AS `Live`,
           (SELECT COUNT(*) FROM `LadderChallenges` c INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
              WHERE c.`LadderID` = l.`LadderID` AND c.`Live` = 1 AND r.`Status` = 'disputed') AS `Disputes`,
           IFNULL((SELECT GROUP_CONCAT(lg.`GroupID` ORDER BY lg.`GroupID`) FROM `LadderGroups` lg WHERE lg.`LadderID` = l.`LadderID`), '') AS `GroupIDs`
        FROM `Ladders` l INNER JOIN `Sections` s ON s.`SectionID` = l.`SectionID`
        WHERE l.`ClubID` = _ClubID
        ORDER BY l.`Status` = 'open' DESC, l.`Name`;
    SELECT 'disputes' AS _set, c.`ChallengeID`, c.`LadderID`, l.`Name` AS `LadderName`, pa.`Name` AS `ChallengerName`, pb.`Name` AS `ChallengedName`,
           r.`ScoreText`, r.`EnteredByName`, r.`DisputedByName`, r.`DisputeReason`, DATE_FORMAT(r.`DisputedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `DisputedAt`
        FROM `LadderChallenges` c
        INNER JOIN `Ladders` l ON l.`LadderID` = c.`LadderID`
        INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        WHERE c.`ClubID` = _ClubID AND c.`Live` = 1 AND r.`Status` = 'disputed'
        ORDER BY r.`DisputedAt`;
    SELECT 'sections' AS _set, s.`SectionID`, s.`Sport`
        FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
        WHERE s.`ClubID` = _ClubID AND s.`Active` = 1 AND sp.`Kind` = 'racket'
        ORDER BY s.`Sport`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, g.`SectionID`
        FROM `ClubGroups` g INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` AND se.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
        ORDER BY g.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
