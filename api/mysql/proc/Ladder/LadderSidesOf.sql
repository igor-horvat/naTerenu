USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderSidesOf`;
DELIMITER $$
CREATE PROCEDURE `LadderSidesOf`(
    IN  _UserID      INT UNSIGNED,
    IN  _ChallengeID INT UNSIGNED,
    OUT _Sides       TINYINT UNSIGNED   -- bit 1 the challenger's side, bit 2 the challenged's (3: a guardian of both players)
)
MyProc:BEGIN
    -- INTERNAL (task 73; PLAN §4.20 steps 3-4): FOR WHICH SIDE OF A CHALLENGE DOES THIS USER ACT -- the player's own account or a FULL
    -- guardian of the player (MemberAccessCheck), never a helper. Selects nothing.
    DECLARE mya, myb, myclub, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Sides = 0;
    SELECT IFNULL(pa.`MemberID`, 0), IFNULL(pb.`MemberID`, 0), c.`ClubID` INTO mya, myb, myclub
        FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    IF mya > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mya, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN
            SET _Sides = _Sides | 1;
        END IF;
    END IF;
    IF myb > 0 THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, myb, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN
            SET _Sides = _Sides | 2;
        END IF;
    END IF;
END $$

DELIMITER ;
