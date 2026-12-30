USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteAuditSets`;
DELIMITER $$
CREATE PROCEDURE `VoteAuditSets`(
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- EVERYTHING A CHECK OF A VOTE'S CHAIN READS (task 81; PLAN §4.26 step 4): the vote, its chain, the casts, the public ballots, the
    -- secret box (its random keys and choices: no member), the roll, the proposals, options and files -- exactly the rows
    -- voteChain.ts verifyChain checks against each other. Called by VoteChainGet (the board, once the vote is counted or cancelled)
    -- and by bin/CheckVoteChain.js (the server's own check, straight on the database). Reads only; no access check of its own:
    -- internal, never a route.
    -- Sets: vote { VoteID, Secret, Status, ContentHash, OpenedAt, FinishedAt, Binding, Majority, Quorum, StartsAt, EndsAt }, chain [{ Seq, Kind, At, Payload, PrevHash, Hash }],
    --       casts [{ MemberID, CastAs, Receipt, ChainSeq }], ballots [{ MemberID, ProposalID, Answer, Picks }],
    --       box [{ BallotKey, ProposalID, Answer, Picks }], roll [{ MemberID, Eligible, Reason, Casts }],
    --       proposals [{ ProposalID, Seq, Kind, Title, Text, Seats }], options [{ OptionID, ProposalID, Seq, Label }],
    --       files [{ FileID, FileName, Sha256, SizeBytes }], decision [{ DecisionID, Year, Number, Text }] (the register's entry: its
    --       text names the `closed` event's hash, an anchor outside the chain).
    -- Task 82 (PLAN §4.27): vote + Mode, ParentVoteID, ItemSeq, RoundNo. A ROUND also: round { the AssemblyRounds row: who could vote
    -- in numbers, PaperDoneAt }, voters [{ MemberID, Via, Paper, HolderMemberID, ProxyID }] (frozen at its opening), paper [{ Ballots,
    -- Invalid, ChoicesKey }] (a secret round's confirmed totals). A SESSION also: assembly { the rules copied at the call },
    -- items [the agenda], attendance [{ MemberID, Via, Paper, Method, InAt, OutAt }], proxies [{ ProxyID, PrincipalMemberID,
    -- HolderMemberID, Sha256, Status }], rounds [{ VoteID, ItemSeq, RoundNo, FinishedAt, ClosedHash }] and minutes [{ Text,
    -- TextSha256, ScanSha256, LockedAt, LockedHash }].
    SELECT 'vote' AS _set, v.`VoteID`, v.`Secret`, v.`Status`, v.`ContentHash`, DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%d %H:%i:%s') AS `OpenedAt`,
           DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%d %H:%i:%s') AS `FinishedAt`, v.`Binding`, v.`Majority`, v.`Quorum`,
           DATE_FORMAT(v.`StartsAt`, '%Y-%m-%d %H:%i:%s') AS `StartsAt`, DATE_FORMAT(v.`EndsAt`, '%Y-%m-%d %H:%i:%s') AS `EndsAt`,
           v.`Mode`, v.`ParentVoteID`, v.`ItemSeq`, v.`RoundNo`
        FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    SELECT 'chain' AS _set, c.`Seq`, c.`Kind`, DATE_FORMAT(c.`At`, '%Y-%m-%d %H:%i:%s') AS `At`, c.`Payload`, c.`PrevHash`, c.`Hash`
        FROM `VoteChain` c WHERE c.`VoteID` = _VoteID ORDER BY c.`Seq`;
    SELECT 'casts' AS _set, k.`MemberID`, k.`CastAs`, k.`Receipt`, k.`ChainSeq`
        FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID ORDER BY k.`ChainSeq`;
    SELECT 'ballots' AS _set, b.`MemberID`, b.`ProposalID`, b.`Answer`, CAST(b.`Picks` AS CHAR CHARACTER SET utf8mb4) AS `Picks`
        FROM `VoteBallots` b WHERE b.`VoteID` = _VoteID ORDER BY b.`MemberID`, b.`ProposalID`;
    SELECT 'box' AS _set, s.`BallotKey`, s.`ProposalID`, s.`Answer`, CAST(s.`Picks` AS CHAR CHARACTER SET utf8mb4) AS `Picks`
        FROM `VoteSecretBallots` s WHERE s.`VoteID` = _VoteID ORDER BY s.`BallotKey`;
    SELECT 'roll' AS _set, r.`MemberID`, r.`Eligible`, r.`Reason`, r.`Casts`
        FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID ORDER BY r.`MemberID`;
    SELECT 'proposals' AS _set, p.`ProposalID`, p.`Seq`, p.`Kind`, p.`Title`, p.`Text`, p.`Seats`
        FROM `VoteProposals` p WHERE p.`VoteID` = _VoteID ORDER BY p.`Seq`;
    SELECT 'options' AS _set, o.`OptionID`, o.`ProposalID`, o.`Seq`, o.`Label`
        FROM `VoteOptions` o INNER JOIN `VoteProposals` p ON p.`ProposalID` = o.`ProposalID`
        WHERE p.`VoteID` = _VoteID ORDER BY p.`Seq`, o.`Seq`;
    SELECT 'files' AS _set, f.`FileID`, f.`FileName`, f.`Sha256`, f.`SizeBytes` FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID ORDER BY f.`FileID`;
    SELECT 'decision' AS _set, d.`DecisionID`, d.`Year`, d.`Number`, d.`Text` FROM `Decisions` d WHERE d.`VoteID` = _VoteID;
    -- task 82: a round
    SELECT 'round' AS _set, r.`SessionVoteID`, r.`ItemID`, r.`RoundNo`, r.`Reason`, r.`Minutes`, r.`Present`, r.`Room`, r.`Online`, r.`Proxies`,
           r.`PaperVoters`, r.`Quorum`, r.`Reduced`, r.`Seats`, DATE_FORMAT(r.`PaperDoneAt`, '%Y-%m-%d %H:%i:%s') AS `PaperDoneAt`
        FROM `AssemblyRounds` r WHERE r.`VoteID` = _VoteID;
    SELECT 'voters' AS _set, rv.`MemberID`, rv.`Via`, rv.`Paper`, rv.`HolderMemberID`, rv.`ProxyID`
        FROM `AssemblyRoundVoters` rv WHERE rv.`VoteID` = _VoteID ORDER BY rv.`MemberID`;
    SELECT 'paper' AS _set, e.`Ballots`, e.`Invalid`, e.`ChoicesKey`
        FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = _VoteID AND e.`Kind` = 'totals' AND e.`Status` = 'confirmed';
    -- task 82: a session
    SELECT 'assembly' AS _set, a.`Regular`, a.`Place`, a.`Remote`, a.`ProxiesAllowed`, a.`ProxyLimit`, a.`TieRule`, a.`WaitMinutes`, a.`WaitQuorum`,
           DATE_FORMAT(a.`WaitStartedAt`, '%Y-%m-%d %H:%i:%s') AS `WaitStartedAt`
        FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    SELECT 'items' AS _set, i.`ItemID`, i.`Seq`, i.`Title`, i.`Text`, i.`Decides`, i.`TypeCode`, i.`Majority`, i.`Secret`, i.`Kind`, i.`Seats`,
           CAST(i.`Options` AS CHAR CHARACTER SET utf8mb4) AS `Options`, i.`Represents`
        FROM `AssemblyItems` i WHERE i.`VoteID` = _VoteID ORDER BY i.`Seq`;
    SELECT 'attendance' AS _set, t.`MemberID`, t.`Via`, t.`Paper`, t.`Method`, DATE_FORMAT(t.`InAt`, '%Y-%m-%d %H:%i:%s') AS `InAt`,
           DATE_FORMAT(t.`OutAt`, '%Y-%m-%d %H:%i:%s') AS `OutAt`
        FROM `AssemblyAttendance` t WHERE t.`VoteID` = _VoteID ORDER BY t.`MemberID`;
    SELECT 'proxies' AS _set, x.`ProxyID`, x.`PrincipalMemberID`, x.`HolderMemberID`, x.`Sha256`, x.`Status`
        FROM `AssemblyProxies` x WHERE x.`VoteID` = _VoteID ORDER BY x.`ProxyID`;
    SELECT 'rounds' AS _set, v.`VoteID`, v.`ItemSeq`, v.`RoundNo`, DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%d %H:%i:%s') AS `FinishedAt`,
           (SELECT c.`Hash` FROM `VoteChain` c WHERE c.`VoteID` = v.`VoteID` AND c.`Kind` = 'closed' ORDER BY c.`Seq` DESC LIMIT 1) AS `ClosedHash`
        FROM `Votes` v WHERE v.`ParentVoteID` = _VoteID AND v.`Mode` = 'round' ORDER BY v.`VoteID`;
    SELECT 'minutes' AS _set, m.`Text`, m.`TextSha256`, m.`ScanSha256`, DATE_FORMAT(m.`LockedAt`, '%Y-%m-%d %H:%i:%s') AS `LockedAt`, m.`LockedHash`
        FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
END $$

DELIMITER ;
