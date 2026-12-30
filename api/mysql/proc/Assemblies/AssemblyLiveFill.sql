USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyLiveFill`;
DELIMITER $$
CREATE PROCEDURE `AssemblyLiveFill`(
    IN _VoteID INT UNSIGNED            -- the session
)
MyProc:BEGIN
    -- WHO COULD VOTE IF A ROUND OPENED NOW (task 82; PLAN §4.27 steps 1, 3, 4) -- THE ONE PLACE the live quorum and a round's voters
    -- are worked out (AssemblyGet's counts, AssemblyRoundOpen's freeze; voteSession.ts liveCounts is the twin):
    --   tmpAsmVoters (MemberID, Via, Paper, HolderMemberID, ProxyID) = every member of the roll WITH THE RIGHT TO VOTE who is in now
    --   (AssemblyAttendance, no OutAt: room | online, Paper), then every member represented by an ACTIVE proxy whose holder is in
    --   now and has the right -- a principal who is in votes themself (the INSERT IGNORE keeps their own row). A proxy's ballot is on
    --   paper when its holder's is. Internal: no transaction, selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmVoters`;
    CREATE TEMPORARY TABLE `tmpAsmVoters` (
        `MemberID`       int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Via`            varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Paper`          tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `HolderMemberID` int(11) UNSIGNED NULL,
        `ProxyID`        int(11) UNSIGNED NULL
    ) ENGINE=MEMORY;
    INSERT INTO `tmpAsmVoters` (`MemberID`, `Via`, `Paper`)
        SELECT a.`MemberID`, a.`Via`, a.`Paper` FROM `AssemblyAttendance` a
        INNER JOIN `VoteRoll` r ON r.`VoteID` = a.`VoteID` AND r.`MemberID` = a.`MemberID` AND r.`Eligible` = 1
        WHERE a.`VoteID` = _VoteID AND a.`OutAt` IS NULL;
    INSERT IGNORE INTO `tmpAsmVoters` (`MemberID`, `Via`, `Paper`, `HolderMemberID`, `ProxyID`)
        SELECT p.`PrincipalMemberID`, 'proxy', h.`Paper`, p.`HolderMemberID`, p.`ProxyID` FROM `AssemblyProxies` p
        INNER JOIN `VoteRoll` r ON r.`VoteID` = p.`VoteID` AND r.`MemberID` = p.`PrincipalMemberID` AND r.`Eligible` = 1
        INNER JOIN `AssemblyAttendance` h ON h.`VoteID` = p.`VoteID` AND h.`MemberID` = p.`HolderMemberID` AND h.`OutAt` IS NULL
        INNER JOIN `VoteRoll` hr ON hr.`VoteID` = p.`VoteID` AND hr.`MemberID` = p.`HolderMemberID` AND hr.`Eligible` = 1
        WHERE p.`VoteID` = _VoteID AND p.`Status` = 'active';
END $$

DELIMITER ;
