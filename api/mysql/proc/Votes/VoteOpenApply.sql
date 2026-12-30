USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteOpenApply`;
DELIMITER $$
CREATE PROCEDURE `VoteOpenApply`(
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A VOTE OPENS: THE TEXT IS LOCKED (task 81; PLAN §4.26 step 1). Once its start has come (and it is called, has an end and is not
    -- open yet): the chain's `opened` event carries the content as it opens -- the proposals, their options, the files' fingerprints
    -- and the roll (VoteContentBuild) -- and Votes.ContentHash = SHA2 of that event's Payload. From here the proposals, the files and
    -- the roll take no change (they never took an edit; a file and a correction are refused once the start has come), and a row
    -- changed behind the procs' back is found by bin/CheckVoteChain.js. A mistake = cancel and call again.
    -- MUST BE CALLED INSIDE THE CALLER'S TRANSACTION WITH THE VOTE'S ROW LOCKED. Internal: selects nothing.
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mystarts, myends, myopened DATETIME DEFAULT NULL;
    DECLARE mycontent MEDIUMTEXT DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`Status`, v.`StartsAt`, v.`EndsAt`, v.`OpenedAt` INTO mystatus, mystarts, myends, myopened
        FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    IF mystatus <> 'called' OR myends IS NULL OR myopened IS NOT NULL OR mystarts > UTC_TIMESTAMP() THEN
        LEAVE MyProc;
    END IF;
    CALL `VoteContentBuild`(_VoteID, mycontent);
    CALL `VoteChainAdd`(_VoteID, 'opened', mycontent, myseq, myhash);
    UPDATE `Votes` v SET v.`OpenedAt` = UTC_TIMESTAMP(), v.`ContentHash` = SHA2(CONVERT(mycontent USING utf8mb4), 256)
        WHERE v.`VoteID` = _VoteID AND v.`OpenedAt` IS NULL;
END $$

DELIMITER ;
