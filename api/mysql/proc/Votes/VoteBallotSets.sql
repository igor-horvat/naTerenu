USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteBallotSets`;
DELIMITER $$
CREATE PROCEDURE `VoteBallotSets`(
    IN _VoteID INT UNSIGNED,
    IN _Board  TINYINT UNSIGNED        -- 1 = VoteGet (the board); 0 = VoteMineGet (a member or a parent: tmpVoteMine filled)
)
MyProc:BEGIN
    -- WHAT TASK 81 ADDS TO A VOTE'S PAGE (PLAN §4.26), for VoteGet and VoteMineGet after their own access check and VoteTick:
    --   ballot { Ballots (1 = it takes ballots: an end and proposals), Phase called | open | finished | cancelled | roll (task 80's:
    --            no ballots), EndsAt, NoticeDays, NoticeArticle, OpenedAt, FinishedAt, ContentHash, Eligible, SmallGroup (secret with
    --            fewer than 5 people with the right to vote), Casts and LastHash (ONLY ONCE COUNTED OR CANCELLED), DecisionID,
    --            DecisionYear, DecisionNumber, RemindedAt },
    --   proposals [{ ProposalID, Seq, Kind, Title, Text, Seats }], options [{ OptionID, ProposalID, Seq, Label }],
    --   files [{ FileID, FileName, MimeType, SizeBytes, Sha256, AddedAt }],
    --   ONLY ONCE COUNTED: result { Casts, Eligible, Payload (the chain's `closed` event: the counts) }, receipts [{ Receipt }] (every
    --   receipt, sorted: a voter finds theirs -- it proves the vote was counted, not what was chosen);
    --   a member (_Board 0): casts [{ MemberID, Receipt, CastAs, CastByName, CastAt, ChainHash }] and, A PUBLIC VOTE ONLY, myBallots
    --   [{ MemberID, ProposalID, Answer, Picks }] -- the caller's own members only;
    --   the board (_Board 1), ONLY ONCE COUNTED: voters [{ MemberID, MemberNo, Name, Surname, CastAs, CastByName, CastAt }] and, A
    --   PUBLIC VOTE ONLY, named [{ MemberID, Name, Surname, ProposalID, Answer, Picks }] (public votes record who voted how).
    -- NO TURNOUT AND NO COUNT BEFORE THE END, FOR ANYBODY. A secret vote's choices are never joined to a member here or anywhere.
    -- Internal: no transaction.
    DECLARE myfinished DATETIME DEFAULT NULL;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysecret TINYINT UNSIGNED DEFAULT 0;
    DECLARE myshow TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`FinishedAt`, v.`Status`, v.`Secret` INTO myfinished, mystatus, mysecret FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    SET myshow = IF(myfinished IS NOT NULL OR mystatus = 'cancelled', 1, 0);
    SELECT 'ballot' AS _set,
           IF(v.`EndsAt` IS NOT NULL AND EXISTS (SELECT 1 FROM `VoteProposals` p WHERE p.`VoteID` = v.`VoteID`), 1, 0) AS `Ballots`,
           IF(v.`Status` = 'cancelled', 'cancelled', IF(v.`EndsAt` IS NULL, 'roll',
              IF(v.`FinishedAt` IS NOT NULL, 'finished', IF(v.`OpenedAt` IS NULL AND v.`StartsAt` > UTC_TIMESTAMP(), 'called',
                 IF(v.`EndsAt` <= UTC_TIMESTAMP(), 'finished', 'open'))))) AS `Phase`,
           DATE_FORMAT(v.`EndsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`, v.`NoticeDays`, v.`NoticeArticle`,
           DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OpenedAt`, DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`,
           v.`ContentHash`, (SELECT COUNT(*) FROM `VoteRoll` r WHERE r.`VoteID` = v.`VoteID` AND r.`Eligible` = 1) AS `Eligible`,
           IF(v.`Secret` = 1 AND (SELECT COUNT(*) FROM `VoteRoll` r WHERE r.`VoteID` = v.`VoteID` AND r.`Eligible` = 1) < 5, 1, 0) AS `SmallGroup`,
           IF(myshow = 1, (SELECT COUNT(*) FROM `VoteCasts` k WHERE k.`VoteID` = v.`VoteID`), NULL) AS `Casts`,
           IF(myshow = 1, (SELECT c.`Hash` FROM `VoteChain` c WHERE c.`VoteID` = v.`VoteID` ORDER BY c.`Seq` DESC LIMIT 1), NULL) AS `LastHash`,
           v.`DecisionID`, d.`Year` AS `DecisionYear`, d.`Number` AS `DecisionNumber`,
           DATE_FORMAT(v.`RemindedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `RemindedAt`
        FROM `Votes` v LEFT JOIN `Decisions` d ON d.`DecisionID` = v.`DecisionID`
        WHERE v.`VoteID` = _VoteID;
    SELECT 'proposals' AS _set, p.`ProposalID`, p.`Seq`, p.`Kind`, p.`Title`, p.`Text`, p.`Seats`
        FROM `VoteProposals` p WHERE p.`VoteID` = _VoteID ORDER BY p.`Seq`;
    SELECT 'options' AS _set, o.`OptionID`, o.`ProposalID`, o.`Seq`, o.`Label`
        FROM `VoteOptions` o INNER JOIN `VoteProposals` p ON p.`ProposalID` = o.`ProposalID`
        WHERE p.`VoteID` = _VoteID ORDER BY p.`Seq`, o.`Seq`;
    SELECT 'files' AS _set, f.`FileID`, f.`FileName`, f.`MimeType`, f.`SizeBytes`, f.`Sha256`, DATE_FORMAT(f.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`
        FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID ORDER BY f.`FileID`;
    IF myfinished IS NOT NULL THEN
        SELECT 'result' AS _set, (SELECT COUNT(*) FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID) AS `Casts`,
               (SELECT COUNT(*) FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`Eligible` = 1) AS `Eligible`, c.`Payload`
            FROM `VoteChain` c WHERE c.`VoteID` = _VoteID AND c.`Kind` = 'closed' ORDER BY c.`Seq` DESC LIMIT 1;
        SELECT 'receipts' AS _set, k.`Receipt` FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID ORDER BY k.`Receipt`;
    END IF;
    IF IFNULL(_Board, 0) = 0 THEN
        SELECT 'casts' AS _set, k.`MemberID`, k.`Receipt`, k.`CastAs`, k.`CastByName`, DATE_FORMAT(k.`CastAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CastAt`,
               c.`Hash` AS `ChainHash`
            FROM `tmpVoteMine` x INNER JOIN `VoteCasts` k ON k.`VoteID` = _VoteID AND k.`MemberID` = x.`MemberID`
            LEFT JOIN `VoteChain` c ON c.`VoteID` = k.`VoteID` AND c.`Seq` = k.`ChainSeq`
            ORDER BY k.`CastID`;
        IF mysecret = 0 THEN
            SELECT 'myBallots' AS _set, b.`MemberID`, b.`ProposalID`, b.`Answer`, CAST(b.`Picks` AS CHAR CHARACTER SET utf8mb4) AS `Picks`
                FROM `tmpVoteMine` x INNER JOIN `VoteBallots` b ON b.`VoteID` = _VoteID AND b.`MemberID` = x.`MemberID`
                ORDER BY b.`MemberID`, b.`ProposalID`;
        END IF;
    ELSEIF myfinished IS NOT NULL THEN
        SELECT 'voters' AS _set, k.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, k.`CastAs`, k.`CastByName`,
               DATE_FORMAT(k.`CastAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CastAt`
            FROM `VoteCasts` k LEFT JOIN `VoteRoll` r ON r.`VoteID` = k.`VoteID` AND r.`MemberID` = k.`MemberID`
            WHERE k.`VoteID` = _VoteID ORDER BY r.`Surname`, r.`Name`, k.`MemberID`;
        IF mysecret = 0 THEN
            SELECT 'named' AS _set, b.`MemberID`, r.`Name`, r.`Surname`, b.`ProposalID`, b.`Answer`,
                   CAST(b.`Picks` AS CHAR CHARACTER SET utf8mb4) AS `Picks`
                FROM `VoteBallots` b LEFT JOIN `VoteRoll` r ON r.`VoteID` = b.`VoteID` AND r.`MemberID` = b.`MemberID`
                WHERE b.`VoteID` = _VoteID ORDER BY r.`Surname`, r.`Name`, b.`MemberID`, b.`ProposalID`;
        END IF;
    END IF;
END $$

DELIMITER ;
