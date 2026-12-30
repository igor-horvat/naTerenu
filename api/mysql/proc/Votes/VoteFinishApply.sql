USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteFinishApply`;
DELIMITER $$
CREATE PROCEDURE `VoteFinishApply`(
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A VOTE ENDS AND IS COUNTED (task 81; PLAN §4.26 step 5). Once its end has come (called, opened, not counted yet): the counts
    -- per proposal (VoteCountFill), the number of casts and of the roll's members with the right to vote, THE BOX'S HASH (a secret
    -- vote: every VoteSecretBallots row ordered by its key; a public one: every VoteBallots row by member and proposal) and THE
    -- RECEIPTS' HASH (every receipt, sorted) go into the chain's `closed` event, and Votes.FinishedAt is set: ONLY FROM HERE does anybody
    -- see a turnout or a result (VoteBallotSets). The quorum and the majority are worked out from that event's counts by voteCount.ts
    -- with the vote's frozen rules. When ClubSendCheck 'parents' passes, an alert `vote_result` to whoever the call told; the alerts go
    -- into tmpVoteTickAlerts for the caller to push.
    -- TASK 82, A ROUND OF A SESSION (Mode 'round'): counted once its paper is done (AssemblyRounds.PaperDoneAt) AND its minutes are
    -- over OR every member who votes by phone (or by proxy) has voted (`Early` 1). Its `closed` event adds Present (who could vote:
    -- the present and the represented at the opening, the base of its quorum and of a "present" majority), Voters (of them by
    -- room / online / proxy), PaperVoters, and for a SECRET round the paper totals typed twice at the desk (PaperBallots,
    -- PaperInvalid, PaperCounts: as Counts). No alert: the room sees it.
    -- MUST BE CALLED INSIDE THE CALLER'S TRANSACTION WITH THE VOTE'S ROW LOCKED, after VoteOpenApply. Internal: selects nothing.
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myends, myopened, myfinished DATETIME DEFAULT NULL;
    DECLARE myclub, mylastnotif, myno INT UNSIGNED DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mysecret, mybinding TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycasts, myeligible, mysendcode INT DEFAULT 0;
    DECLARE mycounts, mybox, myreceipts, mypayload MEDIUMTEXT DEFAULT NULL;
    DECLARE mytitle VARCHAR(200) DEFAULT '';
    DECLARE myclubname VARCHAR(101) DEFAULT '';
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mymode VARCHAR(10) DEFAULT 'vote';
    DECLARE myearly TINYINT UNSIGNED DEFAULT 0;
    DECLARE mypaperdone DATETIME DEFAULT NULL;
    DECLARE mypresent, myroom, myonline, myproxies, mypapervoters, mywaiting, myballots, myinvalid INT DEFAULT 0;
    DECLARE mypaper MEDIUMTEXT DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`Status`, v.`EndsAt`, v.`OpenedAt`, v.`FinishedAt`, v.`ClubID`, v.`Secret`, v.`Binding`, v.`No`, v.`Year`, v.`Title`, v.`Mode`
        INTO mystatus, myends, myopened, myfinished, myclub, mysecret, mybinding, myno, myyear, mytitle, mymode
        FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    IF mystatus <> 'called' OR myends IS NULL OR myopened IS NULL OR myfinished IS NOT NULL THEN
        LEAVE MyProc;
    END IF;
    IF mymode = 'round' THEN
        SELECT r.`PaperDoneAt`, r.`Present`, r.`Room`, r.`Online`, r.`Proxies`, r.`PaperVoters`
            INTO mypaperdone, mypresent, myroom, myonline, myproxies, mypapervoters
            FROM `AssemblyRounds` r WHERE r.`VoteID` = _VoteID LIMIT 1;
        IF mypaperdone IS NULL THEN
            LEAVE MyProc;
        END IF;
        IF myends > UTC_TIMESTAMP() THEN
            SELECT COUNT(*) INTO mywaiting FROM `AssemblyRoundVoters` rv
                WHERE rv.`VoteID` = _VoteID AND rv.`Paper` = 0
                  AND NOT EXISTS (SELECT 1 FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID AND k.`MemberID` = rv.`MemberID`);
            IF mywaiting > 0 THEN
                LEAVE MyProc;
            END IF;
            SET myearly = 1;
        END IF;
        IF mysecret = 1 THEN
            SELECT e.`ChoicesKey`, e.`Ballots`, e.`Invalid` INTO mypaper, myballots, myinvalid FROM `AssemblyPaperEntries` e
                WHERE e.`VoteID` = _VoteID AND e.`Kind` = 'totals' AND e.`Status` = 'confirmed' LIMIT 1;
        END IF;
    ELSEIF myends > UTC_TIMESTAMP() THEN
        LEAVE MyProc;
    END IF;
    SET SESSION group_concat_max_len = 16777216;
    CALL `VoteCountFill`(_VoteID);
    SELECT COUNT(*) INTO mycasts FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID;
    SELECT COUNT(*) INTO myeligible FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`Eligible` = 1;
    SELECT GROUP_CONCAT(CONCAT('[', c.`ProposalID`, ',"', c.`Answer`, '",', c.`OptionID`, ',', c.`Votes`, ']')
                        ORDER BY c.`ProposalID`, c.`Answer`, c.`OptionID` SEPARATOR ',')
        INTO mycounts FROM `tmpVoteCounts` c;
    IF mysecret = 1 THEN
        SELECT GROUP_CONCAT(CONCAT_WS(':', s.`BallotKey`, s.`ProposalID`, s.`Answer`, IFNULL(CAST(s.`Picks` AS CHAR CHARACTER SET utf8mb4), ''))
                            ORDER BY s.`BallotKey` SEPARATOR '\n')
            INTO mybox FROM `VoteSecretBallots` s WHERE s.`VoteID` = _VoteID;
    ELSE
        SELECT GROUP_CONCAT(CONCAT_WS(':', b.`MemberID`, b.`ProposalID`, b.`Answer`, IFNULL(CAST(b.`Picks` AS CHAR CHARACTER SET utf8mb4), ''))
                            ORDER BY b.`MemberID`, b.`ProposalID` SEPARATOR '\n')
            INTO mybox FROM `VoteBallots` b WHERE b.`VoteID` = _VoteID;
    END IF;
    SELECT GROUP_CONCAT(k.`Receipt` ORDER BY k.`Receipt` SEPARATOR ',') INTO myreceipts FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID;
    SET mypayload = CAST(JSON_OBJECT('Casts', mycasts, 'Eligible', myeligible, 'Secret', mysecret,
                                     'Counts', CAST(CONCAT('[', IFNULL(mycounts, ''), ']') AS JSON),
                                     'BoxHash', SHA2(CONVERT(IFNULL(mybox, '') USING utf8mb4), 256),
                                     'ReceiptsHash', SHA2(CONVERT(IFNULL(myreceipts, '') USING utf8mb4), 256)) AS CHAR CHARACTER SET utf8mb4);
    IF mymode = 'round' THEN
        SET mypayload = CAST(JSON_MERGE_PATCH(CAST(mypayload AS JSON),
            JSON_OBJECT('Present', mypresent, 'Voters', JSON_OBJECT('Room', myroom, 'Online', myonline, 'Proxies', myproxies),
                        'PaperVoters', mypapervoters, 'Early', myearly,
                        'PaperBallots', IF(mysecret = 1, myballots, 0), 'PaperInvalid', IF(mysecret = 1, myinvalid, 0),
                        'PaperCounts', CAST(IF(mysecret = 1 AND mypaper IS NOT NULL, mypaper, '[]') AS JSON))) AS CHAR CHARACTER SET utf8mb4);
    END IF;
    CALL `VoteChainAdd`(_VoteID, 'closed', mypayload, myseq, myhash);
    UPDATE `Votes` v SET v.`FinishedAt` = UTC_TIMESTAMP() WHERE v.`VoteID` = _VoteID AND v.`FinishedAt` IS NULL;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteCounts`;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    IF mysendcode = 0 AND mymode = 'vote' THEN
        CALL `VoteTellFill`(_VoteID, 0, 0);
        SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
        SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT t.`UserID`, NULL, 'vote_result', _VoteID,
                   LEFT(CONCAT(IF(mybinding = 1, IF(t.`LangID` = 1, 'Vote counted', 'Glasanje prebrojano'),
                                  IF(t.`LangID` = 1, 'Consultation counted, not a decision of the club', 'Savjetovanje prebrojano, nije odluka kluba')),
                               ' ', myno, '/', myyear, ' · ', IFNULL(myclubname, ''), ': ', mytitle), 255)
            FROM `tmpVoteTell` t;
        INSERT INTO `tmpVoteTickAlerts` (`NotificationID`, `UserID`, `Type`, `RefID`, `Message`, `Push`)
            SELECT n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(t.`Push`, 0)
            FROM `Notifications` n LEFT JOIN `tmpVoteTell` t ON t.`UserID` = n.`UserID`
            WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_result' AND n.`RefID` = _VoteID;
    END IF;
END $$

DELIMITER ;
