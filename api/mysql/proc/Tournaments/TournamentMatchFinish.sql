USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentMatchFinish`;
DELIMITER $$
CREATE PROCEDURE `TournamentMatchFinish`(
    IN _MatchID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21 step 5): A MATCH'S RESULT IS CONFIRMED (by the other side, by the board, from the court side or by
    -- the 48 hours), inside the caller's transaction: the match 'played' with its winner (the result's WinnerSide: 1 = Entry1), the
    -- winner on in the bracket (TournamentMatchAdvance). A ROUND ROBIN event is 'finished' once every match of it is played (its order is
    -- the table's: tournamentRules.ts groupTable -- wins, then sets, then games). Its court block stays: the match was played there.
    -- Selects nothing.
    DECLARE myresult, mye1, mye2, mywinner, myevent, mytournament, mydraw INT UNSIGNED DEFAULT 0;
    DECLARE mywinside TINYINT UNSIGNED DEFAULT 0;
    DECLARE myformat VARCHAR(16) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT IFNULL(m.`ResultID`, 0), IFNULL(m.`Entry1ID`, 0), IFNULL(m.`Entry2ID`, 0), m.`TournamentEventID`, m.`TournamentID`, m.`DrawID`
        INTO myresult, mye1, mye2, myevent, mytournament, mydraw
        FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0) AND m.`Status` = 'ready';
    IF myresult = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT r.`WinnerSide` INTO mywinside FROM `MatchResults` r WHERE r.`ResultID` = myresult AND r.`Status` = 'confirmed';
    IF mywinside NOT IN (1, 2) THEN
        LEAVE MyProc;
    END IF;
    SET mywinner = IF(mywinside = 1, mye1, mye2);
    UPDATE `TournamentMatches` SET `Status` = 'played', `WinnerEntryID` = mywinner WHERE `MatchID` = _MatchID;
    CALL `TournamentMatchAdvance`(_MatchID, mywinner);
    SELECT e.`Format` INTO myformat FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    IF myformat = 'roundrobin'
       AND NOT EXISTS (SELECT 1 FROM `TournamentMatches` m WHERE m.`DrawID` = mydraw AND m.`Status` IN ('waiting', 'ready')) THEN
        UPDATE `TournamentEvents` SET `Status` = 'finished' WHERE `TournamentEventID` = myevent;
        IF NOT EXISTS (SELECT 1 FROM `TournamentEvents` e WHERE e.`TournamentID` = mytournament AND e.`Status` NOT IN ('finished', 'cancelled')) THEN
            UPDATE `Tournaments` SET `Status` = 'finished' WHERE `TournamentID` = mytournament AND `Status` = 'published';
        END IF;
    END IF;
END $$

DELIMITER ;
