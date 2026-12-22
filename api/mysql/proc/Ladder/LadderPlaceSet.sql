USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderPlaceSet`;
DELIMITER $$
CREATE PROCEDURE `LadderPlaceSet`(
    IN _LadderID     INT UNSIGNED,
    IN _PlayerID     INT UNSIGNED,      -- LadderPlayers.LadderPlayerID (Status 'active')
    IN _To           INT,               -- the place (clamped to 1..N); NULL = off the ladder. Not on it yet: joins at the bottom
    IN _Reason       VARCHAR(10),       -- LadderMoves.Reason: join | challenge | no_answer | declined | hand | inactive | leave | erase
    IN _ChallengeID  INT UNSIGNED,      -- NULL / 0 = none
    IN _ByUserID     INT UNSIGNED,      -- the board's move by hand (NULL otherwise)
    IN _ByName       VARCHAR(100),
    IN _Note         VARCHAR(200)
)
MyProc:BEGIN
    -- INTERNAL (task 73; PLAN §4.20 step 4): THE ONE WRITER OF LadderPlayers.Position, and of LadderMoves. The twin of ladderRules.ts
    -- placeSet (ladder.db.spec.ts on random ladders): the player to a place, THE PLAYERS BETWEEN SHIFTED BY ONE, so the places stay
    -- 1..N with no gap and none twice (the unique key (LadderID, Position) would refuse a second; the shifts run in the order it
    -- allows: the player first out to NULL, then the others one by one away from the free place, then the player in). Every place
    -- that changed is a row of LadderMoves -- the moved player first (Main 1), then the shifted ones from the top (Main 0) -- with
    -- the reason, the challenge and, for the board's move, who and why. The caller holds the transaction and the ladder's row lock
    -- (SELECT ... FOR UPDATE on Ladders), and sets Status for a join or a leave. Selects nothing.
    DECLARE myfrom, myto, mycount INT DEFAULT NULL;
    DECLARE mych INT UNSIGNED DEFAULT NULLIF(IFNULL(_ChallengeID, 0), 0);
    DECLARE mybyname VARCHAR(100) DEFAULT LEFT(IFNULL(_ByName, ''), 100);
    DECLARE mynote VARCHAR(200) DEFAULT LEFT(IFNULL(_Note, ''), 200);
    SELECT p.`Position` INTO myfrom FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = _PlayerID AND p.`LadderID` = _LadderID LIMIT 1;
    SELECT COUNT(*) INTO mycount FROM `LadderPlayers` p WHERE p.`LadderID` = _LadderID AND p.`Position` IS NOT NULL;
    IF _To IS NULL THEN
        IF myfrom IS NULL THEN
            LEAVE MyProc;
        END IF;
        INSERT INTO `LadderMoves` (`LadderID`, `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ChallengeID`, `ByUserID`, `ByName`, `Note`)
            VALUES (_LadderID, _PlayerID, myfrom, NULL, _Reason, 1, mych, _ByUserID, mybyname, mynote);
        INSERT INTO `LadderMoves` (`LadderID`, `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ChallengeID`)
            SELECT _LadderID, p.`LadderPlayerID`, p.`Position`, p.`Position` - 1, _Reason, 0, mych
            FROM `LadderPlayers` p WHERE p.`LadderID` = _LadderID AND p.`Position` > myfrom ORDER BY p.`Position`;
        UPDATE `LadderPlayers` SET `Position` = NULL WHERE `LadderPlayerID` = _PlayerID;
        UPDATE `LadderPlayers` SET `Position` = `Position` - 1 WHERE `LadderID` = _LadderID AND `Position` > myfrom ORDER BY `Position` ASC;
        LEAVE MyProc;
    END IF;
    IF myfrom IS NULL THEN
        SET myto = mycount + 1;
        UPDATE `LadderPlayers` SET `Position` = myto WHERE `LadderPlayerID` = _PlayerID;
        INSERT INTO `LadderMoves` (`LadderID`, `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ChallengeID`, `ByUserID`, `ByName`, `Note`)
            VALUES (_LadderID, _PlayerID, NULL, myto, _Reason, 1, mych, _ByUserID, mybyname, mynote);
        LEAVE MyProc;
    END IF;
    SET myto = LEAST(GREATEST(1, _To), mycount);
    IF myto = myfrom THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `LadderMoves` (`LadderID`, `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ChallengeID`, `ByUserID`, `ByName`, `Note`)
        VALUES (_LadderID, _PlayerID, myfrom, myto, _Reason, 1, mych, _ByUserID, mybyname, mynote);
    IF myto < myfrom THEN
        -- up: the players from the new place to the old one down one
        INSERT INTO `LadderMoves` (`LadderID`, `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ChallengeID`)
            SELECT _LadderID, p.`LadderPlayerID`, p.`Position`, p.`Position` + 1, _Reason, 0, mych
            FROM `LadderPlayers` p WHERE p.`LadderID` = _LadderID AND p.`Position` >= myto AND p.`Position` < myfrom ORDER BY p.`Position`;
        UPDATE `LadderPlayers` SET `Position` = NULL WHERE `LadderPlayerID` = _PlayerID;
        UPDATE `LadderPlayers` SET `Position` = `Position` + 1
            WHERE `LadderID` = _LadderID AND `Position` >= myto AND `Position` < myfrom ORDER BY `Position` DESC;
    ELSE
        -- down: the players after the old place to the new one up one
        INSERT INTO `LadderMoves` (`LadderID`, `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ChallengeID`)
            SELECT _LadderID, p.`LadderPlayerID`, p.`Position`, p.`Position` - 1, _Reason, 0, mych
            FROM `LadderPlayers` p WHERE p.`LadderID` = _LadderID AND p.`Position` > myfrom AND p.`Position` <= myto ORDER BY p.`Position`;
        UPDATE `LadderPlayers` SET `Position` = NULL WHERE `LadderPlayerID` = _PlayerID;
        UPDATE `LadderPlayers` SET `Position` = `Position` - 1
            WHERE `LadderID` = _LadderID AND `Position` > myfrom AND `Position` <= myto ORDER BY `Position` ASC;
    END IF;
    UPDATE `LadderPlayers` SET `Position` = myto WHERE `LadderPlayerID` = _PlayerID;
END $$

DELIMITER ;
