USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteMineGet`;
DELIMITER $$
CREATE PROCEDURE `VoteMineGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE VOTE AS A MEMBER OR A PARENT SEES IT (task 80; PLAN §4.25 steps 2, 5 and 6): the rules frozen at the call -- a consultation
    -- says so --, and THE CALLER'S OWN ROWS of its roll: the members on it the caller acts for at level own or full (a full guardian for a member
    -- under 18 or with no date of birth; never a helper),
    -- each with "has the right to vote" or why not, the board's corrections with their reason, and the objections. Nobody else's
    -- row, never the whole roll, never an amount. No row for the caller (or a club in requested / setup) = 118231 (a 403).
    -- Sets: vote { VoteID, ClubID, ClubName, Year, No, Title, TypeCode, Body, Binding, EVoteArticle, Majority, Quorum, QuorumArticle,
    --              Secret, TypeArticle, StatuteReference, VotersArticle, FeeRule, FeeArticle, MinorsVote, MinorsArticle, ParentVotes,
    --              ParentVotesArticle, StartsAt, RollDate, Status, CancelReason, Open },
    --       mine [{ MemberID, Name, Surname, Level, Category, Age, Eligible, Reason, Casts, AddedLater, CorrectedAt }],
    --       changes [{ ChangeID, MemberID, FromEligible, ToEligible, ToReason, Note, ByRole, At }],
    --       objections [{ ObjectionID, MemberID, Text, Status, CreatedAt, DecidedAt, Note, Mine }];
    -- task 81: the caller's rows come from VoteMineFill; the vote's clock first (VoteTick), then VoteBallotSets' (a member's: ballot,
    -- proposals, options, files, casts -- my members' receipts --, myBallots for a public vote; once counted result and receipts) and
    -- tickAlerts. NOBODY ELSE'S CAST, NO TURNOUT BEFORE THE END.
    DECLARE myn INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `VoteMineFill`(_UserID, _VoteID);
    SELECT COUNT(*) INTO myn FROM `tmpVoteMine` x
        INNER JOIN `Votes` v ON v.`VoteID` = _VoteID
        INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` AND c.`Status` IN ('active', 'paused');
    IF myn = 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteTick`(_VoteID);
    SELECT 'vote' AS _set, v.`VoteID`, v.`ClubID`, c.`ShortName` AS `ClubName`, v.`Year`, v.`No`, v.`Title`, v.`TypeCode`, v.`Body`,
           v.`Binding`, v.`EVoteArticle`, v.`Majority`, v.`Quorum`, v.`QuorumArticle`, v.`Secret`, v.`TypeArticle`,
           s.`Reference` AS `StatuteReference`, s.`VotersArticle`, s.`FeeRule`, s.`FeeArticle`, s.`MinorsVote`, s.`MinorsArticle`,
           s.`ParentVotes`, s.`ParentVotesArticle`, DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`,
           DATE_FORMAT(v.`RollDate`, '%Y-%m-%d') AS `RollDate`, v.`Status`, v.`CancelReason`,
           IF(v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP(), 1, 0) AS `Open`,
           v.`Mode`, v.`ParentVoteID`, v.`ItemSeq`, v.`RoundNo`
        FROM `Votes` v
        INNER JOIN `ClubStatutes` s ON s.`StatuteID` = v.`StatuteID`
        INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        WHERE v.`VoteID` = _VoteID;
    SELECT 'mine' AS _set, r.`MemberID`, r.`Name`, r.`Surname`, x.`Level`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`,
           r.`AddedLater`, DATE_FORMAT(r.`CorrectedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CorrectedAt`
        FROM `tmpVoteMine` x INNER JOIN `VoteRoll` r ON r.`VoteID` = _VoteID AND r.`MemberID` = x.`MemberID`
        ORDER BY (x.`Level` = 'own') DESC, r.`Name`;
    SELECT 'changes' AS _set, h.`ChangeID`, h.`MemberID`, h.`FromEligible`, h.`ToEligible`, h.`ToReason`, h.`Note`, h.`ByRole`,
           DATE_FORMAT(h.`At`, '%Y-%m-%dT%H:%i:%sZ') AS `At`
        FROM `tmpVoteMine` x INNER JOIN `VoteRollChanges` h ON h.`VoteID` = _VoteID AND h.`MemberID` = x.`MemberID`
        ORDER BY h.`ChangeID`;
    SELECT 'objections' AS _set, o.`ObjectionID`, o.`MemberID`, o.`Text`, o.`Status`, DATE_FORMAT(o.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`,
           DATE_FORMAT(o.`DecidedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `DecidedAt`, o.`Note`, IF(IFNULL(o.`ByUserID`, 0) = _UserID, 1, 0) AS `Mine`
        FROM `tmpVoteMine` x INNER JOIN `VoteObjections` o ON o.`VoteID` = _VoteID AND o.`MemberID` = x.`MemberID`
        ORDER BY o.`ObjectionID`;
    CALL `VoteBallotSets`(_VoteID, 0);
    SELECT 'tickAlerts' AS _set, a.`NotificationID`, a.`UserID`, a.`Type`, a.`RefID`, a.`Message`, a.`Push` FROM `tmpVoteTickAlerts` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
