USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteMineFill`;
DELIMITER $$
CREATE PROCEDURE `VoteMineFill`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CALLER'S OWN ROWS OF A VOTE'S ROLL (task 80's rule, moved here by task 81 for VoteMineGet, VoteCast and VoteFileGet):
    -- tmpVoteMine (MemberID, Level) = the members on the roll the caller acts for -- `own` (the member's own account) and `full` (a
    -- full guardian of a member under 18 today, or with no date of birth); never a helper, never anybody else's row.
    -- Internal: no transaction, selects nothing.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteMine`;
    CREATE TEMPORARY TABLE `tmpVoteMine` (
        `MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Level`    varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVoteMine` (`MemberID`, `Level`)
        SELECT r.`MemberID`, 'own' FROM `VoteRoll` r
        INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE r.`VoteID` = _VoteID AND p.`UserID` = _UserID AND IFNULL(_UserID, 0) > 0;
    INSERT IGNORE INTO `tmpVoteMine` (`MemberID`, `Level`)
        SELECT r.`MemberID`, 'full' FROM `VoteRoll` r
        INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        WHERE r.`VoteID` = _VoteID AND IFNULL(_UserID, 0) > 0
          AND (m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, mytoday) < 18);
    -- task 82: in a round of a session, `proxy` = a member whose proxy the caller holds and who was represented at the round's
    -- opening (AssemblyRoundVoters Via proxy: its holder's own account casts that member's one vote)
    INSERT IGNORE INTO `tmpVoteMine` (`MemberID`, `Level`)
        SELECT rv.`MemberID`, 'proxy' FROM `AssemblyRoundVoters` rv
        INNER JOIN `ClubMembers` m ON m.`MemberID` = rv.`HolderMemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE rv.`VoteID` = _VoteID AND rv.`Via` = 'proxy' AND p.`UserID` = _UserID AND IFNULL(_UserID, 0) > 0;
END $$

DELIMITER ;
