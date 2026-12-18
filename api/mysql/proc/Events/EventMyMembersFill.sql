USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventMyMembersFill`;
DELIMITER $$
CREATE PROCEDURE `EventMyMembersFill`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- MY PEOPLE IN EVERY CLUB, FOR THE CALENDAR (task 16): MemberAccessCheck's rule applied to a list, as MembersMine does --
    -- the member records whose person is mine ('own') or a child I have an ACTIVE guardian link to ('full' a guardian,
    -- 'helper' pratnja: PLAN §2.1 lets a helper read the schedule and answer RSVP); 'own' wins over a link; a record nobody
    -- claimed is nobody's; a club in requested / setup shows nothing to parents. Into the TEMPORARY table tmpMyMembers.
    -- Acting for ONE member (EventReplySet) calls MemberAccessCheck itself. Internal; no result set.
    DROP TEMPORARY TABLE IF EXISTS `tmpMyMembers`;
    CREATE TEMPORARY TABLE `tmpMyMembers` (
        `MemberID` int(11) UNSIGNED NOT NULL,
        `ClubID`   int(11) UNSIGNED NOT NULL,
        `PersonID` int(11) UNSIGNED NOT NULL,
        `Level`    varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        PRIMARY KEY (`MemberID`),
        KEY `IX_tmpMyMembers_Club` (`ClubID`)
    ) ENGINE=InnoDB;
    IF IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `tmpMyMembers` (`MemberID`, `ClubID`, `PersonID`, `Level`)
        SELECT m.`MemberID`, m.`ClubID`, m.`PersonID`, x.`Level`
        FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN (
            SELECT p.`PersonID`, 'own' AS `Level` FROM `Persons` p WHERE p.`UserID` = _UserID
            UNION ALL
            SELECT g.`ChildPersonID`, g.`Level` FROM `Guardians` g
                WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
                  AND NOT EXISTS (SELECT 1 FROM `Persons` o WHERE o.`PersonID` = g.`ChildPersonID` AND o.`UserID` = _UserID)
        ) x ON x.`PersonID` = m.`PersonID`;
END $$

DELIMITER ;
