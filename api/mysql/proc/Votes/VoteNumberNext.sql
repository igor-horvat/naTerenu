USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteNumberNext`;
DELIMITER $$
CREATE PROCEDURE `VoteNumberNext`(
    IN  _ClubID INT UNSIGNED,
    IN  _Year   SMALLINT UNSIGNED,
    OUT _No     INT UNSIGNED
)
MyProc:BEGIN
    -- THE NEXT NUMBER OF A VOTE, PER CLUB AND YEAR, WITH NO GAPS ("1/2027"; task 80; PLAN §4.25 step 5) -- THE one place a vote gets
    -- its number. MUST BE CALLED INSIDE THE CALLER'S TRANSACTION (ClubVoteCreate): the counter's row (VoteCounters) is written FIRST,
    -- so its lock is held until the vote is committed -- parallel calls wait for each other, and a call that rolls back takes its
    -- number back with it (DecisionNumberNext's pattern; votes.db.spec.ts races parallel calls). Internal; selects nothing.
    SET _No = 0;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_Year, 0) < 1900 THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `VoteCounters` (`ClubID`, `Year`, `LastNumber`) VALUES (_ClubID, _Year, 1)
        ON DUPLICATE KEY UPDATE `LastNumber` = `LastNumber` + 1;
    SELECT `LastNumber` INTO _No FROM `VoteCounters` WHERE `ClubID` = _ClubID AND `Year` = _Year;
END $$

DELIMITER ;
