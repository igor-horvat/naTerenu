USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderPlayerGet`;
DELIMITER $$
CREATE PROCEDURE `LadderPlayerGet`(
    IN _UserID    INT UNSIGNED,
    IN _PlayerID  INT UNSIGNED          -- LadderPlayers.LadderPlayerID
)
MyProc:BEGIN
    -- A PLAYER'S RESULTS (PLAN §4.20 step 5; task 73): a row of the ladder opens it. WHO: whoever sees the ladder (LadderAccessGet;
    -- 118109). The matches they played on this ladder (the score from the challenger's view and the player's side, so the app writes
    -- it from the player's), and their moves. A move's note (the board's reason for a move by hand) only for the club's staff and the
    -- player's own adults.
    -- Sets: player { LadderPlayerID, LadderID, LadderName, Name, Position, Status, JoinedDay, LastPlayed, Mine, Played, Won },
    --       results { ChallengeID, Side, OpponentName, Won, Kind, Sets, ScoreText, Status, Moved, ClosedDay },
    --       moves { MoveID, FromPos, ToPos, Reason, Main, ChallengeID, ByName, Note, At }.
    DECLARE myclub, myladder, mymember, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, mymine TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT p.`LadderID`, IFNULL(p.`MemberID`, 0) INTO myladder, mymember FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = IFNULL(_PlayerID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymember > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
        SET mymine = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
    END IF;
    SELECT 'player' AS _set, p.`LadderPlayerID`, p.`LadderID`, l.`Name` AS `LadderName`, p.`Name`, p.`Position`, p.`Status`,
           DATE(CONVERT_TZ(p.`JoinedAt`, 'UTC', 'Europe/Zagreb')) AS `JoinedDay`, DATE(CONVERT_TZ(p.`LastPlayedAt`, 'UTC', 'Europe/Zagreb')) AS `LastPlayed`,
           mymine AS `Mine`,
           (SELECT COUNT(*) FROM `LadderChallenges` c WHERE c.`Status` = 'played' AND (c.`ChallengerID` = p.`LadderPlayerID` OR c.`ChallengedID` = p.`LadderPlayerID`)) AS `Played`,
           (SELECT COUNT(*) FROM `LadderChallenges` c WHERE c.`Status` = 'played'
              AND ((c.`ChallengerID` = p.`LadderPlayerID` AND c.`Outcome` = 'challenger') OR (c.`ChallengedID` = p.`LadderPlayerID` AND c.`Outcome` = 'challenged'))) AS `Won`
        FROM `LadderPlayers` p INNER JOIN `Ladders` l ON l.`LadderID` = p.`LadderID`
        WHERE p.`LadderPlayerID` = _PlayerID;
    SELECT 'results' AS _set, c.`ChallengeID`, IF(c.`ChallengerID` = _PlayerID, 1, 2) AS `Side`,
           IF(c.`ChallengerID` = _PlayerID, pb.`Name`, pa.`Name`) AS `OpponentName`,
           IF((c.`ChallengerID` = _PlayerID AND c.`Outcome` = 'challenger') OR (c.`ChallengedID` = _PlayerID AND c.`Outcome` = 'challenged'), 1, 0) AS `Won`,
           r.`Kind`, r.`Sets`, IFNULL(r.`ScoreText`, '') AS `ScoreText`, c.`Status`, c.`Moved`,
           DATE(CONVERT_TZ(c.`ClosedAt`, 'UTC', 'Europe/Zagreb')) AS `ClosedDay`
        FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID` AND r.`Status` = 'confirmed'
        WHERE (c.`ChallengerID` = _PlayerID OR c.`ChallengedID` = _PlayerID) AND c.`Live` = 0 AND c.`Outcome` <> ''
        ORDER BY c.`ClosedAt` DESC, c.`ChallengeID` DESC LIMIT 50;
    SELECT 'moves' AS _set, mv.`MoveID`, mv.`FromPos`, mv.`ToPos`, mv.`Reason`, mv.`Main`, mv.`ChallengeID`,
           IF(mystaff = 1 OR mymine = 1, mv.`ByName`, '') AS `ByName`, IF(mystaff = 1 OR mymine = 1, mv.`Note`, '') AS `Note`,
           DATE_FORMAT(mv.`At`, '%Y-%m-%dT%H:%i:%sZ') AS `At`
        FROM `LadderMoves` mv WHERE mv.`LadderPlayerID` = _PlayerID
        ORDER BY mv.`MoveID` DESC LIMIT 50;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
