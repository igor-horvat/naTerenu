USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderResultFinish`;
DELIMITER $$
CREATE PROCEDURE `LadderResultFinish`(
    IN _ChallengeID INT UNSIGNED       -- its ResultID is the confirmed result
)
MyProc:BEGIN
    -- INTERNAL (task 73; PLAN §4.20 step 4): A CONFIRMED RESULT CLOSES ITS CHALLENGE -- 'played', the winner (side 1 = the challenger),
    -- both players' last match now (the drop for inactivity counts from it), and THE ONE MOVE RULE: the challenger who won takes the
    -- challenged's place NOW (LadderPlaceSet, reason 'challenge'; everyone between down one) when still below them; the challenged
    -- winning moves nobody. Called by LadderResultConfirm, LadderResultEnter (the board's entry), LadderDisputeDecide and the daily
    -- step's 48 hours, inside their transaction and the ladder's row lock. Selects nothing.
    DECLARE myladder, mychallenger, mychallenged, myresult INT UNSIGNED DEFAULT 0;
    DECLARE mywinner TINYINT UNSIGNED DEFAULT 0;
    DECLARE myposa, myposb INT DEFAULT NULL;
    DECLARE mymoved TINYINT UNSIGNED DEFAULT 0;
    SELECT c.`LadderID`, c.`ChallengerID`, c.`ChallengedID`, IFNULL(c.`ResultID`, 0) INTO myladder, mychallenger, mychallenged, myresult
        FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID LIMIT 1;
    SELECT r.`WinnerSide` INTO mywinner FROM `MatchResults` r WHERE r.`ResultID` = myresult AND r.`Status` = 'confirmed' LIMIT 1;
    IF mywinner NOT IN (1, 2) THEN
        LEAVE MyProc;
    END IF;
    SELECT p.`Position` INTO myposa FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenger;
    SELECT p.`Position` INTO myposb FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenged;
    IF mywinner = 1 AND myposa IS NOT NULL AND myposb IS NOT NULL AND myposa > myposb THEN
        CALL `LadderPlaceSet`(myladder, mychallenger, myposb, 'challenge', _ChallengeID, NULL, '', '');
        SET mymoved = 1;
    END IF;
    UPDATE `LadderChallenges` SET `Status` = 'played', `Live` = 0, `Outcome` = IF(mywinner = 1, 'challenger', 'challenged'), `Moved` = mymoved,
            `ClosedAt` = UTC_TIMESTAMP()
        WHERE `ChallengeID` = _ChallengeID;
    UPDATE `LadderPlayers` SET `LastPlayedAt` = UTC_TIMESTAMP() WHERE `LadderPlayerID` IN (mychallenger, mychallenged);
END $$

DELIMITER ;
