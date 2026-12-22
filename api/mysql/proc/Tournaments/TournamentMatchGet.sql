USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentMatchGet`;
DELIMITER $$
CREATE PROCEDURE `TournamentMatchGet`(
    IN _UserID   INT UNSIGNED,
    IN _MatchID  INT UNSIGNED
)
MyProc:BEGIN
    -- ONE MATCH (PLAN §4.21 steps 4-6; task 74): the app's Meč -- who plays, where and when, the result and what I may do with it
    -- (my.Sides: which side's adult I am; my.Referee: a result from the court side; my.Board: a dispute's decision). WHO:
    -- TournamentAccessGet (118147 for anybody else). The result's dispute reason only to the sides and the staff.
    -- Sets: my { Sides, Referee, Board, Staff }, match { MatchID, ClubID, TournamentID, TournamentName, TournamentStatus, TournamentEventID,
    --       EventName, EventKind, Format, Stage, GroupNo, Round, Slot, Rounds, Entry1ID, Entry2ID, Name1, Name2, Seed1, Seed2, Label1,
    --       Label2, Status, WinnerEntryID, PlaceID, Court, StartLocal, NotBefore }, result { ResultID, Status, Kind, Sets, ScoreText,
    --       WinnerSide, RetiredSide, EnteredSide, EnteredByName, ConfirmBy, ConfirmedHow, DisputedByName, DisputeReason }.
    DECLARE myclub, mytournament, mydraw INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref, mysides TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT m.`TournamentID`, m.`DrawID` INTO mytournament, mydraw FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118147 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TournamentSidesOf`(_UserID, _MatchID, mysides);
    SELECT 'my' AS _set, mysides AS `Sides`, myref AS `Referee`, myboard AS `Board`, mystaff AS `Staff`;
    SELECT 'match' AS _set, m.`MatchID`, m.`ClubID`, m.`TournamentID`, t.`Name` AS `TournamentName`, t.`Status` AS `TournamentStatus`,
           m.`TournamentEventID`, e.`Name` AS `EventName`, e.`Kind` AS `EventKind`, e.`Format`, m.`Stage`, m.`GroupNo`, m.`Round`, m.`Slot`,
           (SELECT IFNULL(MAX(x.`Round`), 0) FROM `TournamentMatches` x WHERE x.`DrawID` = mydraw AND x.`Stage` = 'knockout') AS `Rounds`,
           m.`Entry1ID`, m.`Entry2ID`,
           TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))) AS `Name1`,
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), ''))) AS `Name2`,
           ea.`Seed` AS `Seed1`, eb.`Seed` AS `Seed2`, m.`Label1`, m.`Label2`, m.`Status`, m.`WinnerEntryID`, m.`PlaceID`, IFNULL(p.`Name`, '') AS `Court`,
           DATE_FORMAT(m.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, m.`NotBefore`
        FROM `TournamentMatches` m
        INNER JOIN `Tournaments` t ON t.`TournamentID` = m.`TournamentID`
        INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = m.`TournamentEventID`
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        LEFT JOIN `Places` p ON p.`PlaceID` = m.`PlaceID`
        WHERE m.`MatchID` = _MatchID;
    SELECT 'result' AS _set, r.`ResultID`, r.`Status`, r.`Kind`, CAST(r.`Sets` AS CHAR) AS `Sets`, r.`ScoreText`, r.`WinnerSide`, r.`RetiredSide`,
           r.`EnteredSide`, r.`EnteredByName`, DATE_FORMAT(r.`ConfirmBy`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmBy`, r.`ConfirmedHow`,
           IF(mysides > 0 OR mystaff = 1, r.`DisputedByName`, '') AS `DisputedByName`, IF(mysides > 0 OR mystaff = 1, r.`DisputeReason`, '') AS `DisputeReason`
        FROM `TournamentMatches` m INNER JOIN `MatchResults` r ON r.`ResultID` = m.`ResultID`
        WHERE m.`MatchID` = _MatchID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
