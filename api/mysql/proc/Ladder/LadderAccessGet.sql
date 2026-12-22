USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderAccessGet`;
DELIMITER $$
CREATE PROCEDURE `LadderAccessGet`(
    IN  _UserID    INT UNSIGNED,
    IN  _LadderID  INT UNSIGNED,
    OUT _ClubID    INT UNSIGNED,        -- 0 = no such ladder
    OUT _See       TINYINT UNSIGNED,    -- may read the ladder
    OUT _Staff     TINYINT UNSIGNED,    -- any club role
    OUT _Board     TINYINT UNSIGNED     -- the president or the secretary: the ladders, disputes, moves by hand
)
MyProc:BEGIN
    -- INTERNAL (task 73; PLAN §4.20, §2.1): WHO SEES A LADDER. The club's people: anyone with a club role, and anyone who acts for a
    -- CURRENT member record of the club -- their own (a member, a player 16+) or a child's as a FULL guardian. A helper (pratnja)
    -- does not: PLAN §2.1 gives pratnja the schedule, RSVP, attendance and the announcements, not the ladder. The names, places and
    -- results on a ladder are the players' own choice (the join page says it). Selects nothing; the caller answers 118109.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    SET _ClubID = 0, _See = 0, _Staff = 0, _Board = 0;
    SELECT l.`ClubID` INTO _ClubID FROM `Ladders` l WHERE l.`LadderID` = IFNULL(_LadderID, 0) LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _ClubID = IFNULL(_ClubID, 0);
        LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET _Staff = IF(myrole = 1, 1, 0);
    SET _Board = IF(mypres = 1 OR mysec = 1, 1, 0);
    IF _Staff = 1 THEN
        SET _See = 1;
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
