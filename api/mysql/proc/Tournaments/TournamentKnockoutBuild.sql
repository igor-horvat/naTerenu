USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentKnockoutBuild`;
DELIMITER $$
CREATE PROCEDURE `TournamentKnockoutBuild`(
    IN _DrawID INT UNSIGNED,
    IN _Size   SMALLINT UNSIGNED       -- the knockout's lines, a power of two 2..64; its first round is already in
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21 step 3): THE REST OF A KNOCKOUT, inside the caller's transaction (TournamentDrawSave): the rounds
    -- after the first, 'waiting' (Size / 4 matches in round 2, ... the final), each match linked to the next (round + 1, slot (s + 1)
    -- DIV 2; an odd slot is the next one's side 1, an even one side 2: tournamentRules.ts nextOf), the first round 'ready' where both
    -- sides are in and 'bye' where one is -- a bye's entry goes on at once (TournamentMatchAdvance). Selects nothing.
    DECLARE myevent, mytournament, myclub, mymatch, mywinner INT UNSIGNED DEFAULT 0;
    DECLARE myrounds, myr, myslots, mys INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT d.`TournamentEventID`, e.`TournamentID`, d.`ClubID` INTO myevent, mytournament, myclub
        FROM `TournamentDraws` d INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = d.`TournamentEventID`
        WHERE d.`DrawID` = IFNULL(_DrawID, 0);
    IF IFNULL(myevent, 0) = 0 OR IFNULL(_Size, 0) < 2 THEN
        LEAVE MyProc;
    END IF;
    SET myslots = _Size;
    WHILE myslots > 1 DO
        SET myrounds = myrounds + 1, myslots = myslots DIV 2;
    END WHILE;
    SET myr = 2;
    WHILE myr <= myrounds DO
        SET myslots = _Size DIV POW(2, myr), mys = 1;
        WHILE mys <= myslots DO
            INSERT INTO `TournamentMatches` (`DrawID`, `TournamentEventID`, `TournamentID`, `ClubID`, `Stage`, `GroupNo`, `Round`, `Slot`, `Status`)
                VALUES (_DrawID, myevent, mytournament, myclub, 'knockout', 0, myr, mys, 'waiting');
            SET mys = mys + 1;
        END WHILE;
        SET myr = myr + 1;
    END WHILE;
    UPDATE `TournamentMatches` m
        INNER JOIN `TournamentMatches` n ON n.`DrawID` = m.`DrawID` AND n.`Stage` = 'knockout' AND n.`Round` = m.`Round` + 1 AND n.`Slot` = (m.`Slot` + 1) DIV 2
        SET m.`NextMatchID` = n.`MatchID`, m.`NextSide` = IF(m.`Slot` MOD 2 = 1, 1, 2)
        WHERE m.`DrawID` = _DrawID AND m.`Stage` = 'knockout';
    UPDATE `TournamentMatches` SET `Status` = 'ready'
        WHERE `DrawID` = _DrawID AND `Stage` = 'knockout' AND `Round` = 1 AND `Entry1ID` IS NOT NULL AND `Entry2ID` IS NOT NULL;
    UPDATE `TournamentMatches` SET `Status` = 'bye', `WinnerEntryID` = IFNULL(`Entry1ID`, `Entry2ID`)
        WHERE `DrawID` = _DrawID AND `Stage` = 'knockout' AND `Round` = 1 AND (`Entry1ID` IS NULL) <> (`Entry2ID` IS NULL);
    SET mymatch = IFNULL((SELECT MIN(m.`MatchID`) FROM `TournamentMatches` m WHERE m.`DrawID` = _DrawID AND m.`Stage` = 'knockout' AND m.`Status` = 'bye'), 0);
    WHILE mymatch > 0 DO
        SELECT m.`WinnerEntryID` INTO mywinner FROM `TournamentMatches` m WHERE m.`MatchID` = mymatch;
        CALL `TournamentMatchAdvance`(mymatch, mywinner);
        SET mymatch = IFNULL((SELECT MIN(m.`MatchID`) FROM `TournamentMatches` m
                              WHERE m.`DrawID` = _DrawID AND m.`Stage` = 'knockout' AND m.`Status` = 'bye' AND m.`MatchID` > mymatch), 0);
    END WHILE;
END $$

DELIMITER ;
