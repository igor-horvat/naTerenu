USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchAccessGet`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchAccessGet`(
    IN  _UserID     INT UNSIGNED,
    IN  _EventID    INT UNSIGNED,
    IN  _OccurDate  DATE,                -- the occurrence (its ORIGINAL day)
    OUT _Code       INT,                 -- 0 | 118191 (403: no such event, or nothing of it for me) | 117707 not a day of it | 118192 not a team's match
    OUT _ClubID     INT UNSIGNED,
    OUT _SportCode  VARCHAR(30),
    OUT _Staff      TINYINT UNSIGNED,    -- any club role (sees the squad and the lineup as they are made)
    OUT _Picker     TINYINT UNSIGNED,    -- the president, the secretary, a coach of one of the event's groups: squad, lineup, call, result
    OUT _Scorer     TINYINT UNSIGNED     -- a picker, or a team manager of one of the event's groups: the taps of the match
)
MyProc:BEGIN
    -- INTERNAL (task 79; PLAN §4.24): WHO MAY DO WHAT WITH A TEAM'S MATCH. The event: of kind 'match', not deleted, its first group's
    -- section a sport of the kind 'team' and the club's feature 'matches' on (ClubFeatureCheck; else 118192 -- a racket club's match
    -- keeps its own results, tasks 73 and 74). WHO SEES IT: anyone with a club role, and the adults (own, full, helper) of a member on the
    -- occurrence's list or in its squad. Leaves tmpEventOcc with the one occurrence. Selects nothing.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myfeat TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfc INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE mysportkind VARCHAR(12) DEFAULT '';
    DECLARE mygroupcoach, mygroupmgr, myonlist, myinsquad TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0, _ClubID = 0, _SportCode = '', _Staff = 0, _Picker = 0, _Scorer = 0;
    SELECT e.`ClubID`, e.`Kind` INTO _ClubID, mykind FROM `Events` e WHERE e.`EventID` = IFNULL(_EventID, 0) AND e.`DeletedAt` IS NULL LIMIT 1;
    SET _ClubID = IFNULL(_ClubID, 0);
    IF _ClubID = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _Code = 118191; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    CALL `EventOccurrencesFill`(0, _EventID, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY);
    DELETE FROM `tmpEventOcc` WHERE NOT (`OccurDate` <=> _OccurDate);
    SET _Staff = IF(myrole = 1, 1, 0);
    IF _Staff = 0 THEN
        CALL `EventOccMembersFill`();
        CALL `EventMyMembersFill`(_UserID);
        -- a temporary table cannot be read twice in one statement: the two questions one at a time
        SET myonlist = IF(EXISTS (SELECT 1 FROM `tmpOccMembers` o INNER JOIN `tmpMyMembers` my ON my.`MemberID` = o.`MemberID`), 1, 0);
        SET myinsquad = IF(EXISTS (SELECT 1 FROM `TeamMatches` tm
                               INNER JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = tm.`TeamMatchID` AND tp.`Status` = 'called'
                               INNER JOIN `tmpMyMembers` my ON my.`MemberID` = tp.`MemberID`
                           WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate), 1, 0);
        IF myonlist = 0 AND myinsquad = 0 THEN
            SET _Code = 118191; LEAVE MyProc;
        END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `tmpEventOcc`) THEN
        SET _Code = 117707; LEAVE MyProc;
    END IF;
    SELECT sp.`Code`, sp.`Kind` INTO _SportCode, mysportkind
        FROM `EventGroups` eg
        INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
        INNER JOIN `Sections` s ON s.`SectionID` = g.`SectionID`
        INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
        WHERE eg.`EventID` = _EventID ORDER BY eg.`GroupID` LIMIT 1;
    CALL `ClubFeatureCheck`(_ClubID, 'matches', myfc);
    IF mykind <> 'match' OR IFNULL(mysportkind, '') <> 'team' OR myfc <> 0 THEN
        SET _Code = 118192; LEAVE MyProc;
    END IF;
    SET _SportCode = IFNULL(_SportCode, '');
    SET mygroupcoach = IF(EXISTS (
        SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE eg.`EventID` = _EventID AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` = 'coach'), 1, 0);
    SET mygroupmgr = IF(EXISTS (
        SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE eg.`EventID` = _EventID AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` = 'team_manager'), 1, 0);
    SET _Picker = IF(mypres = 1 OR mysec = 1 OR mygroupcoach = 1, 1, 0);
    SET _Scorer = IF(_Picker = 1 OR mygroupmgr = 1, 1, 0);
END $$

DELIMITER ;
