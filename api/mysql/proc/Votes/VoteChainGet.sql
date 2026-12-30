USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteChainGet`;
DELIMITER $$
CREATE PROCEDURE `VoteChainGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A VOTE'S CHAIN FOR THE BOARD TO CHECK (task 81; PLAN §4.26 step 4): VoteBoardAccess of the vote's club (any other caller
    -- 118231), the vote's clock first (VoteTick), then ONLY ONCE THE VOTE IS COUNTED OR CANCELLED (118259 while it runs: the chain
    -- would say who voted when). The sets are VoteAuditSets'; the API runs voteChain.ts verifyChain over them and answers the findings.
    -- Sets: VoteAuditSets' + tickAlerts.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub = 0 OR mycode <> 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteTick`(_VoteID);
    IF NOT EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _VoteID AND (v.`FinishedAt` IS NOT NULL OR v.`Status` = 'cancelled')) THEN
        SELECT 118259 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteAuditSets`(_VoteID);
    SELECT 'tickAlerts' AS _set, a.`NotificationID`, a.`UserID`, a.`Type`, a.`RefID`, a.`Message`, a.`Push` FROM `tmpVoteTickAlerts` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
