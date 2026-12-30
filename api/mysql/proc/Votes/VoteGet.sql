USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteGet`;
DELIMITER $$
CREATE PROCEDURE `VoteGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE VOTE FOR THE BOARD (task 80; PLAN §4.25 steps 4-5): its rules as frozen at the call, the statute version it was called
    -- under, THE ROLL (every member on it, with or without the right and why not; as frozen and as now), its log of corrections and the
    -- objections with what was written. VoteBoardAccess of the vote's club: the board only; any other caller 118231 (a 403: nobody
    -- learns a vote exists). Also what the roll's PDF prints (votes.controller, audited as vote.roll-export).
    -- Sets: vote { VoteID, ClubID, ClubName, Year, No, Title, TypeCode, Body, StatuteID, StatuteVersion, StatuteReference, AdoptedOn,
    --              Binding, EVoteArticle, Majority, Quorum, QuorumArticle, Secret, TypeArticle, VotersArticle, FeeRule, FeeArticle,
    --              MinorsVote, MinorsArticle, ParentVotes, ParentVotesArticle, StartsAt, RollDate, RollSize, RollEligible, Status,
    --              CalledByName, CalledByRole, CalledAt, CancelledByName, CancelledAt, CancelReason, Open (1 = the roll still changes) },
    --       access { Role, CanEnter },
    --       roll [{ MemberID, MemberNo, Name, Surname, Category, Age, Eligible, Reason, Casts, FrozenEligible, FrozenReason, AddedLater,
    --               CorrectedAt }],
    --       changes [{ ChangeID, MemberID, Name, Surname, FromEligible, FromReason, ToEligible, ToReason, Note, ObjectionID, ByName, ByRole, At }],
    --       objections [{ ObjectionID, MemberID, Name, Surname, ByName, Text, Status, CreatedAt, DecidedByName, DecidedAt, Note }];
    -- task 81: the vote's clock first (VoteTick: opened, counted), then VoteBallotSets' (the board's: ballot, proposals, options,
    -- files; once counted result, receipts, voters, named for a public vote) and tickAlerts (VoteTick's `vote_result`, to push).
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
    SELECT 'vote' AS _set, v.`VoteID`, v.`ClubID`, c.`ShortName` AS `ClubName`, v.`Year`, v.`No`, v.`Title`, v.`TypeCode`, v.`Body`,
           v.`StatuteID`, s.`Version` AS `StatuteVersion`, s.`Reference` AS `StatuteReference`,
           DATE_FORMAT(s.`AdoptedOn`, '%Y-%m-%d') AS `AdoptedOn`, v.`Binding`, v.`EVoteArticle`, v.`Majority`, v.`Quorum`,
           v.`QuorumArticle`, v.`Secret`, v.`TypeArticle`, s.`VotersArticle`, s.`FeeRule`, s.`FeeArticle`, s.`MinorsVote`, s.`MinorsArticle`,
           s.`ParentVotes`, s.`ParentVotesArticle`, DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`,
           DATE_FORMAT(v.`RollDate`, '%Y-%m-%d') AS `RollDate`, v.`RollSize`, v.`RollEligible`, v.`Status`, v.`CalledByName`,
           v.`CalledByRole`, DATE_FORMAT(v.`CalledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CalledAt`, v.`CancelledByName`,
           DATE_FORMAT(v.`CancelledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CancelledAt`, v.`CancelReason`,
           IF(v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP(), 1, 0) AS `Open`,
           v.`Mode`, v.`ParentVoteID`, v.`ItemSeq`, v.`RoundNo`
        FROM `Votes` v
        INNER JOIN `ClubStatutes` s ON s.`StatuteID` = v.`StatuteID`
        INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        WHERE v.`VoteID` = _VoteID;
    SELECT 'access' AS _set, myrole AS `Role`, myenter AS `CanEnter`;
    SELECT 'roll' AS _set, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`,
           r.`FrozenEligible`, r.`FrozenReason`, r.`AddedLater`, DATE_FORMAT(r.`CorrectedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CorrectedAt`
        FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID
        ORDER BY r.`Surname`, r.`Name`, r.`MemberNo`;
    SELECT 'changes' AS _set, h.`ChangeID`, h.`MemberID`, r.`Name`, r.`Surname`, h.`FromEligible`, h.`FromReason`, h.`ToEligible`,
           h.`ToReason`, h.`Note`, h.`ObjectionID`, h.`ByName`, h.`ByRole`, DATE_FORMAT(h.`At`, '%Y-%m-%dT%H:%i:%sZ') AS `At`
        FROM `VoteRollChanges` h
        LEFT JOIN `VoteRoll` r ON r.`VoteID` = h.`VoteID` AND r.`MemberID` = h.`MemberID`
        WHERE h.`VoteID` = _VoteID ORDER BY h.`ChangeID`;
    SELECT 'objections' AS _set, o.`ObjectionID`, o.`MemberID`, r.`Name`, r.`Surname`, o.`ByName`, o.`Text`, o.`Status`,
           DATE_FORMAT(o.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`, o.`DecidedByName`,
           DATE_FORMAT(o.`DecidedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `DecidedAt`, o.`Note`
        FROM `VoteObjections` o
        LEFT JOIN `VoteRoll` r ON r.`VoteID` = o.`VoteID` AND r.`MemberID` = o.`MemberID`
        WHERE o.`VoteID` = _VoteID ORDER BY o.`ObjectionID`;
    CALL `VoteBallotSets`(_VoteID, 1);
    SELECT 'tickAlerts' AS _set, a.`NotificationID`, a.`UserID`, a.`Type`, a.`RefID`, a.`Message`, a.`Push` FROM `tmpVoteTickAlerts` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
