USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyMineGet`;
DELIMITER $$
CREATE PROCEDURE `AssemblyMineGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A SESSION FOR A MEMBER AND A GUARDIAN (task 82; PLAN §4.27): only for whom the caller acts on its roll (VoteMineFill: own, or a
    -- full guardian's child), 118267 otherwise, and only in an active or paused club. The session, its agenda, my members' presence,
    -- the proxies my members gave (and may withdraw) and hold, and the rounds: which are open now and how many ballots I may still
    -- give in each (my own members present at its opening by phone, and the members whose proxy I hold). A round's result is read on
    -- the round itself (VoteGet, VoteMineGet), once counted. The meeting's link only to the roll's people.
    -- Sets: session, items, mine, proxiesGiven, proxiesHeld, rounds.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` AND c.`Status` IN ('active', 'paused')
        WHERE v.`VoteID` = _VoteID AND v.`Mode` = 'session' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118267 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteMineFill`(_UserID, _VoteID);
    IF NOT EXISTS (SELECT 1 FROM `tmpVoteMine`) THEN
        SELECT 118267 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyRoundsTick`(_VoteID);
    -- the ballots I may give in each round (one temporary table per statement: MySQL cannot open one twice in a query): my own
    -- members present at its opening by phone, and the members represented by a proxy one of my own members holds
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmHolders`;
    CREATE TEMPORARY TABLE `tmpAsmHolders` (`MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpAsmHolders` (`MemberID`) SELECT x.`MemberID` FROM `tmpVoteMine` x WHERE x.`Level` = 'own';
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmRoundMine`;
    CREATE TEMPORARY TABLE `tmpAsmRoundMine` (
        `RoundID`  int(11) UNSIGNED NOT NULL,
        `MemberID` int(11) UNSIGNED NOT NULL,
        `Cast`     tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`RoundID`, `MemberID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpAsmRoundMine` (`RoundID`, `MemberID`)
        SELECT rv.`VoteID`, rv.`MemberID` FROM `AssemblyRoundVoters` rv
        INNER JOIN `AssemblyRounds` r ON r.`VoteID` = rv.`VoteID` AND r.`SessionVoteID` = _VoteID
        INNER JOIN `tmpVoteMine` x ON x.`MemberID` = rv.`MemberID`
        WHERE rv.`Paper` = 0 AND rv.`Via` <> 'proxy';
    INSERT IGNORE INTO `tmpAsmRoundMine` (`RoundID`, `MemberID`)
        SELECT rv.`VoteID`, rv.`MemberID` FROM `AssemblyRoundVoters` rv
        INNER JOIN `AssemblyRounds` r ON r.`VoteID` = rv.`VoteID` AND r.`SessionVoteID` = _VoteID
        INNER JOIN `tmpAsmHolders` h ON h.`MemberID` = rv.`HolderMemberID`
        WHERE rv.`Paper` = 0 AND rv.`Via` = 'proxy';
    UPDATE `tmpAsmRoundMine` t INNER JOIN `VoteCasts` k ON k.`VoteID` = t.`RoundID` AND k.`MemberID` = t.`MemberID` SET t.`Cast` = 1;
    SELECT 'session' AS _set, v.`VoteID`, v.`ClubID`, c.`ShortName` AS `ClubName`, v.`Year`, v.`No`, v.`Title`, v.`Body`, v.`Status`,
           DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`, DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OpenedAt`,
           DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`, DATE_FORMAT(v.`RollDate`, '%Y-%m-%d') AS `RollDate`,
           v.`RollEligible`, v.`Quorum`, v.`QuorumArticle`, v.`NoticeDays`, v.`NoticeArticle`, v.`CancelReason`,
           a.`Regular`, a.`Place`, a.`Remote`, a.`RemoteArticle`, a.`OnlineUrl`, a.`ProxiesAllowed`, a.`ProxyLimit`, a.`ProxiesArticle`,
           a.`ChairName`, a.`RecorderName`, a.`PostponeReason`, DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS `Now`
        FROM `Votes` v INNER JOIN `Assemblies` a ON a.`VoteID` = v.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        WHERE v.`VoteID` = _VoteID;
    SELECT 'items' AS _set, i.`ItemID`, i.`Seq`, i.`Title`, i.`Text`, i.`Decides`, i.`Kind`, i.`Secret`
        FROM `AssemblyItems` i WHERE i.`VoteID` = _VoteID ORDER BY i.`Seq`;
    SELECT 'mine' AS _set, r.`MemberID`, r.`Name`, r.`Surname`, x.`Level`, r.`Eligible`, r.`Reason`, r.`Casts`,
           a.`Via`, a.`Paper`, DATE_FORMAT(a.`InAt`, '%Y-%m-%dT%H:%i:%sZ') AS `InAt`, DATE_FORMAT(a.`OutAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OutAt`
        FROM `tmpVoteMine` x
        INNER JOIN `VoteRoll` r ON r.`VoteID` = _VoteID AND r.`MemberID` = x.`MemberID`
        LEFT JOIN `AssemblyAttendance` a ON a.`VoteID` = _VoteID AND a.`MemberID` = x.`MemberID`
        ORDER BY (x.`Level` = 'own') DESC, r.`Name`;
    SELECT 'proxiesGiven' AS _set, p.`ProxyID`, p.`PrincipalMemberID`, p.`HolderMemberID`, TRIM(CONCAT(h.`Name`, ' ', h.`Surname`)) AS `HolderName`,
           p.`Status`, DATE_FORMAT(p.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`, DATE_FORMAT(p.`WithdrawnAt`, '%Y-%m-%dT%H:%i:%sZ') AS `WithdrawnAt`,
           p.`WithdrawnHow`
        FROM `AssemblyProxies` p
        INNER JOIN `tmpVoteMine` x ON x.`MemberID` = p.`PrincipalMemberID`
        INNER JOIN `VoteRoll` h ON h.`VoteID` = p.`VoteID` AND h.`MemberID` = p.`HolderMemberID`
        WHERE p.`VoteID` = _VoteID ORDER BY p.`ProxyID`;
    SELECT 'proxiesHeld' AS _set, p.`ProxyID`, p.`PrincipalMemberID`, p.`HolderMemberID`, TRIM(CONCAT(g.`Name`, ' ', g.`Surname`)) AS `PrincipalName`,
           p.`Status`
        FROM `AssemblyProxies` p
        INNER JOIN `tmpVoteMine` x ON x.`MemberID` = p.`HolderMemberID` AND x.`Level` = 'own'
        INNER JOIN `VoteRoll` g ON g.`VoteID` = p.`VoteID` AND g.`MemberID` = p.`PrincipalMemberID`
        WHERE p.`VoteID` = _VoteID ORDER BY p.`ProxyID`;
    SELECT 'rounds' AS _set, r.`VoteID`, v.`ItemSeq`, r.`RoundNo`, v.`Title`, v.`Secret`,
           DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`, DATE_FORMAT(v.`EndsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`,
           DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`,
           IF(v.`FinishedAt` IS NULL AND v.`EndsAt` > UTC_TIMESTAMP(), 1, 0) AS `Open`,
           CAST(IFNULL(q.`Mine`, 0) AS SIGNED) AS `Mine`, CAST(IFNULL(q.`Done`, 0) AS SIGNED) AS `Done`
        FROM `AssemblyRounds` r INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID`
        LEFT JOIN (SELECT t.`RoundID`, COUNT(*) AS `Mine`, CAST(SUM(t.`Cast`) AS UNSIGNED) AS `Done` FROM `tmpAsmRoundMine` t GROUP BY t.`RoundID`) q
            ON q.`RoundID` = r.`VoteID`
        WHERE r.`SessionVoteID` = _VoteID ORDER BY v.`ItemSeq`, r.`RoundNo`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmHolders`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmRoundMine`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
