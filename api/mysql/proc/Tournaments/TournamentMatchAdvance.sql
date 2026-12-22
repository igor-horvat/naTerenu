USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentMatchAdvance`;
DELIMITER $$
CREATE PROCEDURE `TournamentMatchAdvance`(
    IN _MatchID  INT UNSIGNED,
    IN _WinnerID INT UNSIGNED           -- the entry that goes on
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21 step 5): THE WINNER GOES ON IN THE BRACKET BY ITSELF, inside the caller's transaction: into the
    -- next match's side (NextMatchID, NextSide), which is 'ready' once both sides are known; a knockout match with no next one is the
    -- final -- the event is 'finished' with its winner, and the tournament once no event is left to play. Called for a played match
    -- (TournamentMatchFinish) and for a bye (TournamentDrawSave). Selects nothing.
    DECLARE mynext, myevent, mytournament INT UNSIGNED DEFAULT 0;
    DECLARE mynextside TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystage VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT IFNULL(m.`NextMatchID`, 0), IFNULL(m.`NextSide`, 0), m.`Stage`, m.`TournamentEventID`, m.`TournamentID`
        INTO mynext, mynextside, mystage, myevent, mytournament
        FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0);
    IF IFNULL(myevent, 0) = 0 OR IFNULL(_WinnerID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    IF mynext > 0 THEN
        UPDATE `TournamentMatches` SET `Entry1ID` = IF(mynextside = 1, _WinnerID, `Entry1ID`), `Entry2ID` = IF(mynextside = 2, _WinnerID, `Entry2ID`)
            WHERE `MatchID` = mynext;
        UPDATE `TournamentMatches` SET `Status` = 'ready'
            WHERE `MatchID` = mynext AND `Status` = 'waiting' AND `Entry1ID` IS NOT NULL AND `Entry2ID` IS NOT NULL;
    ELSEIF mystage = 'knockout' THEN
        UPDATE `TournamentEvents` SET `Status` = 'finished', `WinnerEntryID` = _WinnerID WHERE `TournamentEventID` = myevent;
        IF NOT EXISTS (SELECT 1 FROM `TournamentEvents` e WHERE e.`TournamentID` = mytournament AND e.`Status` NOT IN ('finished', 'cancelled')) THEN
            UPDATE `Tournaments` SET `Status` = 'finished' WHERE `TournamentID` = mytournament AND `Status` = 'published';
        END IF;
    END IF;
END $$

DELIMITER ;
