USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteTellFill`;
DELIMITER $$
CREATE PROCEDURE `VoteTellFill`(
    IN _VoteID    INT UNSIGNED,
    IN _NotCast   TINYINT UNSIGNED,   -- 0 = everybody the call told (the result); 1 = ONLY WHO MAY STILL VOTE (a reminder)
    IN _ExceptID  INT UNSIGNED        -- never this account (the caller), or 0
)
MyProc:BEGIN
    -- WHO A VOTE TELLS AFTER ITS CALL (task 81; PLAN §4.26 steps 5 and 7): tmpVoteTell (UserID, LangID, Push).
    --   _NotCast 0: as the call -- the roll's own accounts and the full guardians of a member under 18 (or with no date of birth).
    --   _NotCast 1: A REMINDER -- only for the members WITH THE RIGHT TO VOTE who have NOT voted and have not left the club: the
    --               member's own account where the roll says the member casts (Casts self), the full guardians where a parent casts
    --               (Casts guardian). It is worked out from the identity side only (VoteCasts): it says nothing of anybody's choice,
    --               and the message it gets says nothing of how many voted.
    -- Deleted accounts are left out; Push is the person's switch for the club's announcements. Internal: selects nothing.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteTell`;
    CREATE TEMPORARY TABLE `tmpVoteTell` (
        `UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5,
        `Push`   tinyint(1) UNSIGNED NOT NULL DEFAULT 1
    ) ENGINE=MEMORY;
    IF IFNULL(_NotCast, 0) = 0 THEN
        INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
            SELECT p.`UserID` FROM `VoteRoll` r
            INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
            WHERE r.`VoteID` = _VoteID AND p.`UserID` IS NOT NULL;
        INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
            SELECT g.`AdultUserID` FROM `VoteRoll` r
            INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
            WHERE r.`VoteID` = _VoteID AND (r.`Age` IS NULL OR r.`Age` < 18);
    ELSE
        INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
            SELECT p.`UserID` FROM `VoteRoll` r
            INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
            WHERE r.`VoteID` = _VoteID AND r.`Eligible` = 1 AND r.`Casts` = 'self' AND p.`UserID` IS NOT NULL
              AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
              AND NOT EXISTS (SELECT 1 FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID AND k.`MemberID` = r.`MemberID`);
        INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
            SELECT g.`AdultUserID` FROM `VoteRoll` r
            INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
            WHERE r.`VoteID` = _VoteID AND r.`Eligible` = 1 AND r.`Casts` = 'guardian'
              AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
              AND NOT EXISTS (SELECT 1 FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID AND k.`MemberID` = r.`MemberID`);
    END IF;
    DELETE FROM `tmpVoteTell` WHERE `UserID` = IFNULL(_ExceptID, 0);
    DELETE t FROM `tmpVoteTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID` WHERE u.`DeletedAt` IS NOT NULL;
    UPDATE `tmpVoteTell` t
        INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = t.`UserID` AND p.`ClubID` = myclub
        SET t.`Push` = IFNULL(p.`PushOn`, 1), t.`LangID` = IFNULL(u.`LangID`, 5);
END $$

DELIMITER ;
