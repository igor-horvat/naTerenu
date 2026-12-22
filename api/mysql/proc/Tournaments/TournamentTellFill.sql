USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentTellFill`;
DELIMITER $$
CREATE PROCEDURE `TournamentTellFill`(
    IN _MatchID  INT UNSIGNED,          -- a match: Side 1 = Entry1's players, 2 = Entry2's
    IN _EntryID  INT UNSIGNED           -- or (with _MatchID 0) one entry: Side 1 = the player, 2 = the doubles partner
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21, §4.9 rule 2): WHO IS TOLD ABOUT A MATCH OR AN ENTRY, into tmpTournamentTell (UserID, Side,
    -- LangID): for each player the own account (a member, a player 16+) and EVERY FULL GUARDIAN of a child -- "for a child, the
    -- guardians act and see everything" --, never a helper; a guest has nobody. Active accounts only. Selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentTell`;
    CREATE TEMPORARY TABLE `tmpTournamentTell` (
        `UserID`  int(11) UNSIGNED NOT NULL,
        `Side`    tinyint(3) UNSIGNED NOT NULL,
        `LangID`  int(11) UNSIGNED NOT NULL DEFAULT 5,
        PRIMARY KEY (`UserID`, `Side`)
    ) ENGINE=InnoDB;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentTellMembers`;
    CREATE TEMPORARY TABLE `tmpTournamentTellMembers` (
        `MemberID` int(11) UNSIGNED NOT NULL,
        `Side`     tinyint(3) UNSIGNED NOT NULL,
        PRIMARY KEY (`MemberID`, `Side`)
    ) ENGINE=InnoDB;
    IF IFNULL(_MatchID, 0) > 0 THEN
        INSERT IGNORE INTO `tmpTournamentTellMembers` (`MemberID`, `Side`)
            SELECT x.`MemberID`, x.`Side` FROM (
                SELECT e.`MemberID`, 1 AS `Side` FROM `TournamentMatches` m INNER JOIN `TournamentEntries` e ON e.`EntryID` = m.`Entry1ID` WHERE m.`MatchID` = _MatchID
                UNION ALL SELECT e.`PartnerMemberID`, 1 FROM `TournamentMatches` m INNER JOIN `TournamentEntries` e ON e.`EntryID` = m.`Entry1ID` WHERE m.`MatchID` = _MatchID
                UNION ALL SELECT e.`MemberID`, 2 FROM `TournamentMatches` m INNER JOIN `TournamentEntries` e ON e.`EntryID` = m.`Entry2ID` WHERE m.`MatchID` = _MatchID
                UNION ALL SELECT e.`PartnerMemberID`, 2 FROM `TournamentMatches` m INNER JOIN `TournamentEntries` e ON e.`EntryID` = m.`Entry2ID` WHERE m.`MatchID` = _MatchID
            ) x WHERE x.`MemberID` IS NOT NULL;
    ELSE
        INSERT IGNORE INTO `tmpTournamentTellMembers` (`MemberID`, `Side`)
            SELECT x.`MemberID`, x.`Side` FROM (
                SELECT e.`MemberID`, 1 AS `Side` FROM `TournamentEntries` e WHERE e.`EntryID` = IFNULL(_EntryID, 0)
                UNION ALL SELECT e.`PartnerMemberID`, 2 FROM `TournamentEntries` e WHERE e.`EntryID` = IFNULL(_EntryID, 0)
            ) x WHERE x.`MemberID` IS NOT NULL;
    END IF;
    INSERT IGNORE INTO `tmpTournamentTell` (`UserID`, `Side`, `LangID`)
        SELECT u.`UserID`, s.`Side`, u.`LangID`
        FROM `tmpTournamentTellMembers` s
        INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = pe.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    INSERT IGNORE INTO `tmpTournamentTell` (`UserID`, `Side`, `LangID`)
        SELECT u.`UserID`, s.`Side`, u.`LangID`
        FROM `tmpTournamentTellMembers` s
        INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentTellMembers`;
END $$

DELIMITER ;
