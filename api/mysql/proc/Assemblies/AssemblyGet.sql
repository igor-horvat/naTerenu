USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyGet`;
DELIMITER $$
CREATE PROCEDURE `AssemblyGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A SESSION FOR THE BOARD AND THE DESK (task 82; PLAN §4.27): AssemblyAccess (118267 otherwise). Its rounds whose minutes are over
    -- are counted first (AssemblyRoundsTick). NOTHING OF A ROUND'S BALLOTS BEFORE IT IS COUNTED (as a vote's, task 81): a round's
    -- `closed` payload, its hash and the chair's public ballot only once FinishedAt is set; a pending paper entry shows who typed it,
    -- never what (the second person types it blind).
    -- Sets: access { Board, Enter, Desk, Role }, session, items, rounds, roundProposals, roundOptions, roll, attendance, proxies (no
    --       file key), live { Present, Room, Online, Proxies, PaperVoters, Eligible, Quorum, Reduced, QuorumMet }, paperVoters (the open round's paper voters and
    --       their entry's state), paperTotals (a secret round's entries: their state only until confirmed), files, minutes, filings.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myquorum VARCHAR(12) DEFAULT '';
    DECLARE myreduced TINYINT UNSIGNED DEFAULT 0;
    DECLARE myeligible, mypresent INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyRoundsTick`(_VoteID);
    CALL `AssemblyLiveFill`(_VoteID);
    SELECT 'access' AS _set, myboard AS `Board`, myenter AS `Enter`, mydesk AS `Desk`, myrole AS `Role`;
    SELECT 'session' AS _set, v.`VoteID`, v.`ClubID`, c.`ShortName` AS `ClubName`, c.`LegalName` AS `ClubLegalName`, v.`Year`, v.`No`, v.`Title`, v.`Body`,
           v.`Status`, DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`, DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OpenedAt`,
           DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`, DATE_FORMAT(v.`CalledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CalledAt`,
           v.`CalledByName`, DATE_FORMAT(v.`RollDate`, '%Y-%m-%d') AS `RollDate`, v.`RollSize`, v.`RollEligible`, v.`Quorum`, v.`QuorumArticle`,
           v.`NoticeDays`, v.`NoticeArticle`, s.`Reference` AS `StatuteReference`, v.`ContentHash`, v.`CancelReason`,
           a.`Regular`, a.`Place`, a.`Remote`, a.`RemoteArticle`, a.`OnlineUrl`, a.`ProxiesAllowed`, a.`ProxyLimit`, a.`ProxiesArticle`,
           a.`TieRule`, a.`TieArticle`, a.`WaitMinutes`, a.`WaitQuorum`, a.`WaitArticle`, a.`ChairMemberID`, a.`ChairName`,
           a.`RecorderMemberID`, a.`RecorderName`, a.`Verifier1MemberID`, a.`Verifier1Name`, a.`Verifier2MemberID`, a.`Verifier2Name`,
           DATE_FORMAT(a.`WaitStartedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `WaitStartedAt`,
           DATE_FORMAT(a.`WaitStartedAt` + INTERVAL a.`WaitMinutes` MINUTE, '%Y-%m-%dT%H:%i:%sZ') AS `WaitEndsAt`,
           IF(a.`WaitStartedAt` IS NOT NULL AND a.`WaitStartedAt` + INTERVAL a.`WaitMinutes` MINUTE <= UTC_TIMESTAMP(), 1, 0) AS `WaitOver`,
           a.`PostponeReason`, a.`RepeatOfVoteID`, DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS `Now`
        FROM `Votes` v
        INNER JOIN `Assemblies` a ON a.`VoteID` = v.`VoteID`
        INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `ClubStatutes` s ON s.`StatuteID` = v.`StatuteID`
        WHERE v.`VoteID` = _VoteID;
    SELECT 'items' AS _set, i.`ItemID`, i.`Seq`, i.`Title`, i.`Text`, i.`Decides`, i.`TypeCode`, i.`Majority`, i.`Secret`, i.`TypeArticle`,
           i.`Kind`, i.`Seats`, CAST(IFNULL(i.`Options`, JSON_ARRAY()) AS CHAR CHARACTER SET utf8mb4) AS `Options`, i.`Represents`
        FROM `AssemblyItems` i WHERE i.`VoteID` = _VoteID ORDER BY i.`Seq`;
    SELECT 'rounds' AS _set, r.`VoteID`, r.`ItemID`, v.`ItemSeq`, r.`RoundNo`, r.`Reason`, r.`Minutes`, v.`Title`, v.`Secret`, v.`Majority`,
           r.`Quorum`, r.`Reduced`, r.`Seats`, r.`Present`, r.`Room`, r.`Online`, r.`Proxies`, r.`PaperVoters`,
           DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`, DATE_FORMAT(v.`EndsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`,
           DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`, DATE_FORMAT(r.`PaperDoneAt`, '%Y-%m-%dT%H:%i:%sZ') AS `PaperDoneAt`,
           r.`PaperDoneByName`, r.`OpenedByName`, v.`DecisionID`, v.`Binding`, v.`RollEligible`,
           IF(v.`FinishedAt` IS NOT NULL, (SELECT ch.`Payload` FROM `VoteChain` ch WHERE ch.`VoteID` = v.`VoteID` AND ch.`Kind` = 'closed' LIMIT 1), NULL) AS `ClosedPayload`,
           IF(v.`FinishedAt` IS NOT NULL, (SELECT ch.`Hash` FROM `VoteChain` ch WHERE ch.`VoteID` = v.`VoteID` AND ch.`Kind` = 'closed' LIMIT 1), NULL) AS `ClosedHash`,
           IF(v.`FinishedAt` IS NOT NULL AND v.`Secret` = 0,
              (SELECT b.`Answer` FROM `VoteBallots` b INNER JOIN `Assemblies` a ON a.`VoteID` = r.`SessionVoteID`
               WHERE b.`VoteID` = v.`VoteID` AND b.`MemberID` = a.`ChairMemberID` LIMIT 1), NULL) AS `ChairAnswer`
        FROM `AssemblyRounds` r INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID`
        WHERE r.`SessionVoteID` = _VoteID ORDER BY v.`ItemSeq`, r.`RoundNo`;
    SELECT 'roundProposals' AS _set, p.`VoteID`, p.`ProposalID`, p.`Seq`, p.`Kind`, p.`Title`, p.`Seats`
        FROM `VoteProposals` p INNER JOIN `AssemblyRounds` r ON r.`VoteID` = p.`VoteID`
        WHERE r.`SessionVoteID` = _VoteID ORDER BY p.`VoteID`, p.`Seq`;
    SELECT 'roundOptions' AS _set, p.`VoteID`, o.`ProposalID`, o.`OptionID`, o.`Seq`, o.`Label`
        FROM `VoteOptions` o INNER JOIN `VoteProposals` p ON p.`ProposalID` = o.`ProposalID`
        INNER JOIN `AssemblyRounds` r ON r.`VoteID` = p.`VoteID`
        WHERE r.`SessionVoteID` = _VoteID ORDER BY p.`VoteID`, o.`Seq`;
    SELECT 'roll' AS _set, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`
        FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID ORDER BY r.`Surname`, r.`Name`, r.`MemberNo`;
    SELECT 'attendance' AS _set, a.`MemberID`, a.`Via`, a.`Paper`, a.`Method`, DATE_FORMAT(a.`InAt`, '%Y-%m-%dT%H:%i:%sZ') AS `InAt`,
           DATE_FORMAT(a.`OutAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OutAt`, a.`ByName`
        FROM `AssemblyAttendance` a WHERE a.`VoteID` = _VoteID ORDER BY a.`InAt`, a.`MemberID`;
    SELECT 'proxies' AS _set, p.`ProxyID`, p.`PrincipalMemberID`, p.`HolderMemberID`, p.`FileName`, p.`MimeType`, p.`SizeBytes`, p.`Sha256`,
           p.`Status`, p.`AddedByName`, DATE_FORMAT(p.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`, p.`WithdrawnByName`,
           DATE_FORMAT(p.`WithdrawnAt`, '%Y-%m-%dT%H:%i:%sZ') AS `WithdrawnAt`, p.`WithdrawnHow`
        FROM `AssemblyProxies` p WHERE p.`VoteID` = _VoteID ORDER BY p.`ProxyID`;
    -- the quorum NOW: the body's, or the statute's lower one once its wait is over (as AssemblyRoundOpen decides it)
    SELECT IF(a.`WaitStartedAt` IS NOT NULL AND a.`WaitMinutes` > 0 AND a.`WaitStartedAt` + INTERVAL a.`WaitMinutes` MINUTE <= UTC_TIMESTAMP(),
              a.`WaitQuorum`, v.`Quorum`),
           IF(a.`WaitStartedAt` IS NOT NULL AND a.`WaitMinutes` > 0 AND a.`WaitStartedAt` + INTERVAL a.`WaitMinutes` MINUTE <= UTC_TIMESTAMP(), 1, 0),
           v.`RollEligible`
        INTO myquorum, myreduced, myeligible
        FROM `Votes` v INNER JOIN `Assemblies` a ON a.`VoteID` = v.`VoteID` WHERE v.`VoteID` = _VoteID;
    SELECT COUNT(*) INTO mypresent FROM `tmpAsmVoters` t;
    SELECT 'live' AS _set, COUNT(*) AS `Present`, CAST(IFNULL(SUM(t.`Via` = 'room'), 0) AS UNSIGNED) AS `Room`,
           CAST(IFNULL(SUM(t.`Via` = 'online'), 0) AS UNSIGNED) AS `Online`, CAST(IFNULL(SUM(t.`Via` = 'proxy'), 0) AS UNSIGNED) AS `Proxies`,
           CAST(IFNULL(SUM(t.`Paper` = 1), 0) AS UNSIGNED) AS `PaperVoters`, myeligible AS `Eligible`,
           (SELECT COUNT(*) FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`Eligible` = 1) AS `EligibleNow`,
           myquorum AS `Quorum`, myreduced AS `Reduced`,
           IF(mypresent > 0 AND (myquorum = 'none' OR (myquorum = 'third' AND mypresent * 3 >= myeligible)
                                 OR (myquorum = 'half' AND mypresent * 2 > myeligible) OR (myquorum = 'two_thirds' AND mypresent * 3 >= 2 * myeligible)), 1, 0) AS `QuorumMet`
        FROM `tmpAsmVoters` t;
    SELECT 'paperVoters' AS _set, rv.`VoteID` AS `RoundID`, rv.`MemberID`, rv.`Via`, rv.`HolderMemberID`,
           IF(EXISTS (SELECT 1 FROM `VoteCasts` k WHERE k.`VoteID` = rv.`VoteID` AND k.`MemberID` = rv.`MemberID`), 'cast',
              IF(EXISTS (SELECT 1 FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = rv.`VoteID` AND e.`MemberID` = rv.`MemberID`
                         AND e.`Kind` = 'ballot' AND e.`Status` = 'pending'), 'pending', 'none')) AS `Entry`,
           (SELECT e.`EntryID` FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = rv.`VoteID` AND e.`MemberID` = rv.`MemberID`
             AND e.`Kind` = 'ballot' AND e.`Status` = 'pending' LIMIT 1) AS `EntryID`,
           (SELECT e.`EnteredByName` FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = rv.`VoteID` AND e.`MemberID` = rv.`MemberID`
             AND e.`Kind` = 'ballot' AND e.`Status` = 'pending' LIMIT 1) AS `EnteredByName`,
           (SELECT IFNULL(e.`EnteredByUserID`, 0) = _UserID FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = rv.`VoteID` AND e.`MemberID` = rv.`MemberID`
             AND e.`Kind` = 'ballot' AND e.`Status` = 'pending' LIMIT 1) AS `Mine`
        FROM `AssemblyRoundVoters` rv INNER JOIN `AssemblyRounds` r ON r.`VoteID` = rv.`VoteID`
        INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID`
        WHERE r.`SessionVoteID` = _VoteID AND rv.`Paper` = 1 AND v.`FinishedAt` IS NULL AND v.`Secret` = 0
        ORDER BY rv.`VoteID`, rv.`MemberID`;
    SELECT 'paperTotals' AS _set, e.`EntryID`, e.`VoteID` AS `RoundID`, e.`Status`, e.`EnteredByName`, IFNULL(e.`EnteredByUserID`, 0) = _UserID AS `Mine`,
           e.`ConfirmedByName`, IF(e.`Status` = 'confirmed', e.`Ballots`, NULL) AS `Ballots`, IF(e.`Status` = 'confirmed', e.`Invalid`, NULL) AS `Invalid`,
           IF(e.`Status` = 'confirmed', e.`ChoicesKey`, NULL) AS `Counts`
        FROM `AssemblyPaperEntries` e INNER JOIN `AssemblyRounds` r ON r.`VoteID` = e.`VoteID`
        WHERE r.`SessionVoteID` = _VoteID AND e.`Kind` = 'totals' AND e.`Status` <> 'withdrawn' ORDER BY e.`EntryID`;
    SELECT 'files' AS _set, f.`FileID`, f.`FileName`, f.`MimeType`, f.`SizeBytes`, f.`Sha256`, f.`AddedByName`, DATE_FORMAT(f.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`
        FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID ORDER BY f.`FileID`;
    SELECT 'minutes' AS _set, m.`Text`, m.`SavedByName`, DATE_FORMAT(m.`SavedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `SavedAt`, m.`ScanFileName`,
           m.`ScanMimeType`, m.`ScanSizeBytes`, m.`ScanSha256`, m.`ScanByName`, DATE_FORMAT(m.`ScanAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ScanAt`,
           m.`TextSha256`, m.`LockedByName`, DATE_FORMAT(m.`LockedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `LockedAt`, m.`LockedHash`
        FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    SELECT 'filings' AS _set, f.`FilingID`, f.`Kind`, f.`ItemID`, f.`Article`, DATE_FORMAT(f.`DueOn`, '%Y-%m-%d') AS `DueOn`,
           DATE_FORMAT(f.`DoneOn`, '%Y-%m-%d') AS `DoneOn`, f.`DoneByName`, f.`Note`
        FROM `AssemblyFilings` f WHERE f.`VoteID` = _VoteID ORDER BY f.`FilingID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmVoters`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
