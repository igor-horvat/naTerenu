USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderTellFill`;
DELIMITER $$
CREATE PROCEDURE `LadderTellFill`(
    IN _ChallengeID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 73; PLAN §4.20 step 3, §4.9 rule 2): WHO IS TOLD ABOUT A CHALLENGE, into tmpLadderTell (UserID, Side, LangID):
    -- for each side (1 the challenger, 2 the challenged) the player's own account (a member, a player 16+) and EVERY FULL GUARDIAN
    -- of a child -- "for a child, the guardians act and see everything" --, never a helper. Active accounts only. Selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderTell`;
    CREATE TEMPORARY TABLE `tmpLadderTell` (
        `UserID`  int(11) UNSIGNED NOT NULL,
        `Side`    tinyint(3) UNSIGNED NOT NULL,
        `LangID`  int(11) UNSIGNED NOT NULL DEFAULT 5,
        PRIMARY KEY (`UserID`, `Side`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLadderTell` (`UserID`, `Side`, `LangID`)
        SELECT u.`UserID`, s.`Side`, u.`LangID`
        FROM (SELECT c.`ChallengerID` AS `PlayerID`, 1 AS `Side` FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID
              UNION ALL SELECT c.`ChallengedID`, 2 FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID) s
        INNER JOIN `LadderPlayers` lp ON lp.`LadderPlayerID` = s.`PlayerID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID`
        INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = pe.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    INSERT IGNORE INTO `tmpLadderTell` (`UserID`, `Side`, `LangID`)
        SELECT u.`UserID`, s.`Side`, u.`LangID`
        FROM (SELECT c.`ChallengerID` AS `PlayerID`, 1 AS `Side` FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID
              UNION ALL SELECT c.`ChallengedID`, 2 FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID) s
        INNER JOIN `LadderPlayers` lp ON lp.`LadderPlayerID` = s.`PlayerID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
END $$

DELIMITER ;
