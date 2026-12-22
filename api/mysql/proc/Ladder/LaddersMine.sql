USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LaddersMine`;
DELIMITER $$
CREATE PROCEDURE `LaddersMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- "MOJE" › ☰ › RANG-LISTA (PLAN §4.20 step 5; task 73): the ladders of every club where I act for a current member record (my own,
    -- or a child's as a FULL guardian -- never a helper's) and the feature 'ladder' is on (the club active or paused); my players on
    -- them, and the live challenges they are in with what each waits for. Names and places only: no contact of anybody.
    -- Sets: ladders { LadderID, ClubID, ClubName, Name, Sport, Status, Players, RangeUp }, mine { LadderPlayerID, LadderID, MemberID,
    --       Name, Position, Level }, members { ClubID, MemberID, Name, Level } (whom I may join with), challenges { ChallengeID, LadderID,
    --       Status, ChallengerID, ChallengedID, ChallengerName, ChallengedName, ChallengerPos, ChallengedPos, AnswerBy, PlayBy, Times,
    --       PickedTime, ResultStatus, EnteredSide, MySides }.
    CALL `BookingMyMembersFill`(_UserID, 0);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderClubs`;
    CREATE TEMPORARY TABLE `tmpLadderClubs` (`ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLadderClubs` (`ClubID`) SELECT DISTINCT tm.`ClubID` FROM `tmpBookMine` tm;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpFeatureClubs` (`ClubID`) SELECT lc.`ClubID` FROM `tmpLadderClubs` lc;
    CALL `ClubFeaturesFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    DELETE lc FROM `tmpLadderClubs` lc
        LEFT JOIN `tmpClubFeatures` f ON f.`ClubID` = lc.`ClubID` AND f.`Feature` = 'ladder' AND f.`IsOn` = 1
        WHERE f.`ClubID` IS NULL;
    DELETE lc FROM `tmpLadderClubs` lc INNER JOIN `Clubs` c ON c.`ClubID` = lc.`ClubID` WHERE c.`Status` NOT IN ('active', 'paused');
    SELECT 'ladders' AS _set, l.`LadderID`, l.`ClubID`, c.`ShortName` AS `ClubName`, l.`Name`, s.`Sport`, l.`Status`, l.`RangeUp`,
           (SELECT COUNT(*) FROM `LadderPlayers` p WHERE p.`LadderID` = l.`LadderID` AND p.`Position` IS NOT NULL) AS `Players`
        FROM `Ladders` l INNER JOIN `tmpLadderClubs` t ON t.`ClubID` = l.`ClubID`
        INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID` INNER JOIN `Sections` s ON s.`SectionID` = l.`SectionID`
        ORDER BY l.`Status` = 'closed', c.`ShortName`, l.`Name`;
    SELECT 'mine' AS _set, p.`LadderPlayerID`, p.`LadderID`, p.`MemberID`, p.`Name`, p.`Position`, tm.`Level`
        FROM `LadderPlayers` p INNER JOIN `Ladders` l ON l.`LadderID` = p.`LadderID` INNER JOIN `tmpLadderClubs` t ON t.`ClubID` = l.`ClubID`
        INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = p.`MemberID`
        WHERE p.`Status` = 'active'
        ORDER BY p.`LadderID`, p.`Position`;
    SELECT 'members' AS _set, tm.`ClubID`, tm.`MemberID`, TRIM(CONCAT(tm.`Name`, ' ', tm.`Surname`)) AS `Name`, tm.`Level`
        FROM `tmpBookMine` tm INNER JOIN `tmpLadderClubs` t ON t.`ClubID` = tm.`ClubID`
        ORDER BY tm.`ClubID`, tm.`Level` = 'own' DESC, tm.`Name`;
    -- (a temporary table is read once per query: two copies of my members for the two sides)
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineA`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineB`;
    CREATE TEMPORARY TABLE `tmpLadderMineA` (`MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    CREATE TEMPORARY TABLE `tmpLadderMineB` (`MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLadderMineA` (`MemberID`) SELECT tm.`MemberID` FROM `tmpBookMine` tm;
    INSERT IGNORE INTO `tmpLadderMineB` (`MemberID`) SELECT tm.`MemberID` FROM `tmpBookMine` tm;
    SELECT 'challenges' AS _set, c.`ChallengeID`, c.`LadderID`, c.`Status`, c.`ChallengerID`, c.`ChallengedID`, pa.`Name` AS `ChallengerName`,
           pb.`Name` AS `ChallengedName`, pa.`Position` AS `ChallengerPos`, pb.`Position` AS `ChallengedPos`, c.`AnswerBy`, c.`PlayBy`,
           (c.`Time1Local` IS NOT NULL) + (c.`Time2Local` IS NOT NULL) + (c.`Time3Local` IS NOT NULL) AS `Times`, c.`PickedTime`,
           r.`Status` AS `ResultStatus`, r.`EnteredSide`,
           IF(ma.`MemberID` IS NULL, 0, 1) + IF(mb.`MemberID` IS NULL, 0, 2) AS `MySides`
        FROM `LadderChallenges` c
        INNER JOIN `tmpLadderClubs` t ON t.`ClubID` = c.`ClubID`
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        LEFT JOIN `tmpLadderMineA` ma ON ma.`MemberID` = pa.`MemberID`
        LEFT JOIN `tmpLadderMineB` mb ON mb.`MemberID` = pb.`MemberID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        WHERE c.`Live` = 1 AND (ma.`MemberID` IS NOT NULL OR mb.`MemberID` IS NOT NULL)
        ORDER BY c.`AnswerBy`, c.`ChallengeID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineA`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineB`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderClubs`;
END $$

DELIMITER ;
