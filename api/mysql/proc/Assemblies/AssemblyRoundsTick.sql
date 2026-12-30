USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyRoundsTick`;
DELIMITER $$
CREATE PROCEDURE `AssemblyRoundsTick`(
    IN _VoteID INT UNSIGNED            -- the session
)
MyProc:BEGIN
    -- A READ OF A SESSION COUNTS ITS ROUNDS WHOSE MINUTES ARE OVER FIRST (task 82): VoteTick per round not counted yet (each in a
    -- transaction of its own, the round's row locked; a round whose paper is not done waits: VoteFinishApply). Internal: selects nothing.
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mynext INT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    WHILE TRUE DO
        SET mynext = NULL;
        SELECT MIN(v.`VoteID`) INTO mynext FROM `Votes` v
            WHERE v.`ParentVoteID` = _VoteID AND v.`Mode` = 'round' AND v.`FinishedAt` IS NULL AND v.`VoteID` > myid;
        IF mynext IS NULL THEN
            LEAVE MyProc;
        END IF;
        SET myid = mynext;
        CALL `VoteTick`(myid);
    END WHILE;
END $$

DELIMITER ;
