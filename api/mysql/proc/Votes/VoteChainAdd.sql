USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteChainAdd`;
DELIMITER $$
CREATE PROCEDURE `VoteChainAdd`(
    IN  _VoteID  INT UNSIGNED,
    IN  _Kind    VARCHAR(20),       -- called | roll_changed | file_added | opened | cast | reminder | cancelled | closed | decision
    IN  _Payload MEDIUMTEXT,        -- the event's JSON text, exactly as it is hashed and kept
    OUT _Seq     INT UNSIGNED,
    OUT _Hash    CHAR(64)
)
MyProc:BEGIN
    -- ONE EVENT OF A VOTE'S HASH CHAIN (task 81; PLAN §4.26 step 4) -- THE ONE WRITER of VoteChain (an INSERT, never an UPDATE or a
    -- DELETE: votes.spec.ts reads every proc). The next Seq of the vote (1, 2, 3 ... no gap) and
    --   Hash = SHA2(CONCAT_WS('|', PrevHash, VoteID, Seq, Kind, At 'YYYY-MM-DD HH:MM:SS', Payload), 256)
    -- with PrevHash = the last event's Hash (64 zeros for the first). voteChain.ts chainHash is its twin; bin/CheckVoteChain.js
    -- recomputes every link. MUST BE CALLED INSIDE THE CALLER'S TRANSACTION WITH THE VOTE'S ROW LOCKED (SELECT ... FOR UPDATE on
    -- Votes): two events of one vote never take the same Seq. Internal: no transaction, selects nothing.
    DECLARE myprev CHAR(64) DEFAULT '0000000000000000000000000000000000000000000000000000000000000000';
    DECLARE myat DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Seq = 1, _Hash = '';
    SELECT c.`Seq` + 1, c.`Hash` INTO _Seq, myprev FROM `VoteChain` c WHERE c.`VoteID` = _VoteID ORDER BY c.`Seq` DESC LIMIT 1;
    SET myat = UTC_TIMESTAMP();
    SET _Hash = SHA2(CONCAT_WS('|', myprev, CAST(_VoteID AS CHAR), CAST(_Seq AS CHAR), _Kind, DATE_FORMAT(myat, '%Y-%m-%d %H:%i:%s'),
                               CONVERT(IFNULL(_Payload, '') USING utf8mb4)), 256);
    INSERT INTO `VoteChain` (`VoteID`, `Seq`, `Kind`, `At`, `Payload`, `PrevHash`, `Hash`)
        VALUES (_VoteID, _Seq, _Kind, myat, IFNULL(_Payload, ''), myprev, _Hash);
END $$

DELIMITER ;
