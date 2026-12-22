USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderMovesList`;
DELIMITER $$
CREATE PROCEDURE `LadderMovesList`(
    IN _UserID    INT UNSIGNED,
    IN _LadderID  INT UNSIGNED
)
MyProc:BEGIN
    -- EVERY MOVE ON A LADDER (PLAN §4.20 step 4; task 73): "Klub" › Rang-liste › Promjene. WHO: the club's staff (any role; 118109
    -- for anybody else). Each place that changed, the newest first (the last 300): who moved, from where to where, why (a challenge,
    -- no answer, a decline, the board's hand with its reason, inactivity, a leave, an erase), the challenge and, for a hand move,
    -- the board member who made it.
    -- Sets: moves { MoveID, LadderPlayerID, Name, FromPos, ToPos, Reason, Main, ChallengeID, ByName, Note, At }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    CALL `LadderAccessGet`(_UserID, _LadderID, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'moves' AS _set, mv.`MoveID`, mv.`LadderPlayerID`, p.`Name`, mv.`FromPos`, mv.`ToPos`, mv.`Reason`, mv.`Main`, mv.`ChallengeID`, mv.`ByName`,
           mv.`Note`, DATE_FORMAT(mv.`At`, '%Y-%m-%dT%H:%i:%sZ') AS `At`
        FROM `LadderMoves` mv INNER JOIN `LadderPlayers` p ON p.`LadderPlayerID` = mv.`LadderPlayerID`
        WHERE mv.`LadderID` = _LadderID
        ORDER BY mv.`MoveID` DESC LIMIT 300;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
