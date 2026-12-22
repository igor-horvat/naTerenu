USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderGet`;
DELIMITER $$
CREATE PROCEDURE `LadderGet`(
    IN _UserID    INT UNSIGNED,
    IN _LadderID  INT UNSIGNED
)
MyProc:BEGIN
    -- A LADDER'S PAGE (PLAN §4.20 step 5; task 73): "Moje" › Rang-lista (my place on top, whom I may challenge, my challenges with what
    -- each waits for, the players) and the board's Klub › Rang-liste. WHO: LadderAccessGet (118109): the club's staff and whoever acts
    -- for a current member of the club (own, FULL guardian). Names, places and results only -- never a phone or an e-mail.
    -- Sets: ladder { LadderID, ClubID, ClubName, ClubStatus, Name, SectionID, Sport, Status, JoinScope, RangeUp, AnswerDays, PlayDays,
    --       Unanswered, SafeDays, DropPlaces, DropDays, Players, CanEdit, Staff, Today }, groups { GroupID, Name }, players { LadderPlayerID,
    --       Position, Name, Mine, Busy, Played, Won, LastPlayed }, mine { LadderPlayerID, MemberID, Name, Position, Level, Busy },
    --       safe { ChallengerID, ChallengedID, SafeUntil }, joinable { MemberID, Name, Level }, challenges (live) { ChallengeID, Status,
    --       ChallengerID, ChallengedID, ChallengerName, ChallengedName, ChallengerPos, ChallengedPos, AnswerBy, PlayBy, Times, PickedTime,
    --       ResultStatus, EnteredSide, MySides }, results (the last 30 closed with an outcome) { ChallengeID, Status, ChallengerName,
    --       ChallengedName, Outcome, Moved, ScoreText, Kind, ClosedDay }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `LadderAccessGet`(_UserID, _LadderID, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `BookingMyMembersFill`(_UserID, myclub);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineA`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineB`;
    CREATE TEMPORARY TABLE `tmpLadderMineA` (`MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    CREATE TEMPORARY TABLE `tmpLadderMineB` (`MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLadderMineA` (`MemberID`) SELECT tm.`MemberID` FROM `tmpBookMine` tm;
    INSERT IGNORE INTO `tmpLadderMineB` (`MemberID`) SELECT tm.`MemberID` FROM `tmpBookMine` tm;
    SELECT 'ladder' AS _set, l.`LadderID`, l.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, l.`Name`, l.`SectionID`, s.`Sport`,
           l.`Status`, l.`JoinScope`, l.`RangeUp`, l.`AnswerDays`, l.`PlayDays`, l.`Unanswered`, l.`SafeDays`, l.`DropPlaces`, l.`DropDays`,
           (SELECT COUNT(*) FROM `LadderPlayers` p WHERE p.`LadderID` = l.`LadderID` AND p.`Position` IS NOT NULL) AS `Players`,
           myboard AS `CanEdit`, mystaff AS `Staff`, mytoday AS `Today`
        FROM `Ladders` l INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID` INNER JOIN `Sections` s ON s.`SectionID` = l.`SectionID`
        WHERE l.`LadderID` = _LadderID;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name` FROM `LadderGroups` lg INNER JOIN `ClubGroups` g ON g.`GroupID` = lg.`GroupID`
        WHERE lg.`LadderID` = _LadderID ORDER BY g.`Name`;
    SELECT 'players' AS _set, p.`LadderPlayerID`, p.`Position`, p.`Name`, IF(ma.`MemberID` IS NULL, 0, 1) AS `Mine`,
           IF(EXISTS (SELECT 1 FROM `LadderChallenges` c WHERE c.`Live` = 1 AND (c.`ChallengerID` = p.`LadderPlayerID` OR c.`ChallengedID` = p.`LadderPlayerID`)), 1, 0) AS `Busy`,
           (SELECT COUNT(*) FROM `LadderChallenges` c WHERE c.`Status` = 'played' AND (c.`ChallengerID` = p.`LadderPlayerID` OR c.`ChallengedID` = p.`LadderPlayerID`)) AS `Played`,
           (SELECT COUNT(*) FROM `LadderChallenges` c WHERE c.`Status` = 'played'
              AND ((c.`ChallengerID` = p.`LadderPlayerID` AND c.`Outcome` = 'challenger') OR (c.`ChallengedID` = p.`LadderPlayerID` AND c.`Outcome` = 'challenged'))) AS `Won`,
           DATE(CONVERT_TZ(p.`LastPlayedAt`, 'UTC', 'Europe/Zagreb')) AS `LastPlayed`
        FROM `LadderPlayers` p LEFT JOIN `tmpLadderMineA` ma ON ma.`MemberID` = p.`MemberID`
        WHERE p.`LadderID` = _LadderID AND p.`Position` IS NOT NULL
        ORDER BY p.`Position`;
    SELECT 'mine' AS _set, p.`LadderPlayerID`, p.`MemberID`, p.`Name`, p.`Position`, tm.`Level`,
           IF(EXISTS (SELECT 1 FROM `LadderChallenges` c WHERE c.`Live` = 1 AND (c.`ChallengerID` = p.`LadderPlayerID` OR c.`ChallengedID` = p.`LadderPlayerID`)), 1, 0) AS `Busy`
        FROM `LadderPlayers` p INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = p.`MemberID`
        WHERE p.`LadderID` = _LadderID AND p.`Status` = 'active'
        ORDER BY p.`Position`;
    -- the safe days: whom each of my players may not challenge yet (they defended against them)
    SELECT 'safe' AS _set, c.`ChallengerID`, c.`ChallengedID`,
           MAX(DATE(CONVERT_TZ(c.`ClosedAt`, 'UTC', 'Europe/Zagreb'))) + INTERVAL l.`SafeDays` DAY AS `SafeUntil`
        FROM `LadderChallenges` c INNER JOIN `Ladders` l ON l.`LadderID` = c.`LadderID`
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `tmpLadderMineB` mb ON mb.`MemberID` = pa.`MemberID`
        WHERE c.`LadderID` = _LadderID AND c.`Status` = 'played' AND c.`Outcome` = 'challenged' AND l.`SafeDays` > 0
        GROUP BY c.`ChallengerID`, c.`ChallengedID`, l.`SafeDays`
        HAVING `SafeUntil` >= mytoday;
    SELECT 'joinable' AS _set, tm.`MemberID`, TRIM(CONCAT(tm.`Name`, ' ', tm.`Surname`)) AS `Name`, tm.`Level`
        FROM `tmpBookMine` tm INNER JOIN `Ladders` l ON l.`LadderID` = _LadderID
        WHERE l.`Status` = 'open'
          AND NOT EXISTS (SELECT 1 FROM `LadderPlayers` p WHERE p.`LadderID` = _LadderID AND p.`MemberID` = tm.`MemberID` AND p.`Status` = 'active')
          AND (l.`JoinScope` = 'all' OR EXISTS (SELECT 1 FROM `MemberGroups` mg INNER JOIN `LadderGroups` lg ON lg.`GroupID` = mg.`GroupID` AND lg.`LadderID` = _LadderID
                                                WHERE mg.`MemberID` = tm.`MemberID` AND mg.`ToDate` IS NULL))
        ORDER BY tm.`Level` = 'own' DESC, tm.`Name`;
    SELECT 'challenges' AS _set, c.`ChallengeID`, c.`Status`, c.`ChallengerID`, c.`ChallengedID`, pa.`Name` AS `ChallengerName`,
           pb.`Name` AS `ChallengedName`, pa.`Position` AS `ChallengerPos`, pb.`Position` AS `ChallengedPos`, c.`AnswerBy`, c.`PlayBy`,
           (c.`Time1Local` IS NOT NULL) + (c.`Time2Local` IS NOT NULL) + (c.`Time3Local` IS NOT NULL) AS `Times`, c.`PickedTime`,
           r.`Status` AS `ResultStatus`, r.`EnteredSide`,
           IF(ma.`MemberID` IS NULL, 0, 1) + IF(mb.`MemberID` IS NULL, 0, 2) AS `MySides`
        FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        LEFT JOIN `tmpLadderMineA` ma ON ma.`MemberID` = pa.`MemberID`
        LEFT JOIN `tmpLadderMineB` mb ON mb.`MemberID` = pb.`MemberID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        WHERE c.`LadderID` = _LadderID AND c.`Live` = 1
        ORDER BY (ma.`MemberID` IS NOT NULL OR mb.`MemberID` IS NOT NULL) DESC, c.`ChallengeID`;
    SELECT 'results' AS _set, c.`ChallengeID`, c.`Status`, pa.`Name` AS `ChallengerName`, pb.`Name` AS `ChallengedName`, c.`Outcome`, c.`Moved`,
           IFNULL(r.`ScoreText`, '') AS `ScoreText`, r.`Kind`, DATE(CONVERT_TZ(c.`ClosedAt`, 'UTC', 'Europe/Zagreb')) AS `ClosedDay`
        FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID` AND r.`Status` = 'confirmed'
        WHERE c.`LadderID` = _LadderID AND c.`Live` = 0 AND c.`Outcome` <> ''
        ORDER BY c.`ClosedAt` DESC, c.`ChallengeID` DESC LIMIT 30;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineA`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderMineB`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
