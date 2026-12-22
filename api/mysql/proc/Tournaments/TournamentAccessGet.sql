USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentAccessGet`;
DELIMITER $$
CREATE PROCEDURE `TournamentAccessGet`(
    IN  _UserID        INT UNSIGNED,
    IN  _TournamentID  INT UNSIGNED,
    OUT _ClubID        INT UNSIGNED,        -- 0 = no such tournament
    OUT _See           TINYINT UNSIGNED,    -- may read it (its events, entries, the draw and the order of play, with the names)
    OUT _Staff         TINYINT UNSIGNED,    -- any club role
    OUT _Board         TINYINT UNSIGNED,    -- the president or the secretary: the tournament, its events, entries by hand, seeds, the draw, the order of play
    OUT _Referee       TINYINT UNSIGNED     -- the board or a coach: a result from the court side, confirmed at once
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21, §2.1): WHO SEES A TOURNAMENT. The club's people: anyone with a club role, and anyone who acts
    -- for a CURRENT member record of the club -- their own (a member, a player 16+) or a child's as a FULL guardian -- once the board
    -- has published it (a draft is the staff's). A helper (pratnja) does not: PLAN §2.1 gives pratnja the schedule, RSVP, attendance
    -- and the announcements, as for the ladder. THE NAMES IN A DRAW ARE THE CLUB'S MEMBERS' ONLY: no public route reads a tournament.
    -- Selects nothing; the caller answers 118128 (or its own "no such" code).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytstatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0, _See = 0, _Staff = 0, _Board = 0, _Referee = 0;
    SELECT t.`ClubID`, t.`Status` INTO _ClubID, mytstatus FROM `Tournaments` t WHERE t.`TournamentID` = IFNULL(_TournamentID, 0) LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _ClubID = IFNULL(_ClubID, 0);
        LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET _Staff = IF(myrole = 1, 1, 0);
    SET _Board = IF(mypres = 1 OR mysec = 1, 1, 0);
    SET _Referee = IF(_Board = 1 OR mycoach = 1, 1, 0);
    IF _Staff = 1 THEN
        SET _See = 1;
        LEAVE MyProc;
    END IF;
    IF mytstatus = 'draft' THEN
        LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
               WHERE m.`ClubID` = _ClubID AND p.`UserID` = _UserID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()))
       OR EXISTS (SELECT 1 FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID`
                  WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full' AND m.`ClubID` = _ClubID
                    AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())) THEN
        SET _See = 1;
    END IF;
END $$

DELIMITER ;
