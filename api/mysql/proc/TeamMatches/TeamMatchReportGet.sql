USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchReportGet`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchReportGet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE
)
MyProc:BEGIN
    -- WHAT THE MATCH'S REPORT IS MADE OF (PLAN §4.24 step 6; task 79): the text the coach shares OUTSIDE the club (Podijeli izvješće;
    -- teamMatchRules.ts reportText writes it). A picker. EACH PLAYER'S NAME GOES ONLY WITH THE CONSENT 'results_names' GIVEN NOW
    -- (MemberConsentCheck, the one place) -- else their shirt number; a player under the club's age limit (Young) is never named as a
    -- scorer. No birth date leaves this proc. Sets: match {...}, players [{ MemberID, Name, Surname, ShirtNo, Starter, Young, Consent }],
    -- events (the taps that count).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mystaff, mypicker, myscorer, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylimit TINYINT UNSIGNED DEFAULT 12;
    DECLARE mydone INT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT tp.`MemberID` FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called';
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    CALL `TeamMatchAccessGet`(_UserID, _EventID, _OccurDate, mycode, myclub, mysport, mystaff, mypicker, myscorer);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypicker = 0 THEN
        SELECT 118193 AS exit_code; LEAVE MyProc;
    END IF;
    SET mymatch = IFNULL((SELECT tm.`TeamMatchID` FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate), 0);
    SET mylimit = IFNULL((SELECT c.`MatchStatsMinAge` FROM `Clubs` c WHERE c.`ClubID` = myclub), 12);
    DROP TEMPORARY TABLE IF EXISTS `tmpReportConsent`;
    CREATE TEMPORARY TABLE `tmpReportConsent` (`MemberID` int(11) UNSIGNED NOT NULL, `Consent` tinyint(1) UNSIGNED NOT NULL, PRIMARY KEY (`MemberID`)) ENGINE=InnoDB;
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mymember;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `MemberConsentCheck`(mymember, 'results_names', myhas);
        SET mydone = 0;
        INSERT IGNORE INTO `tmpReportConsent` (`MemberID`, `Consent`) VALUES (mymember, myhas);
    END LOOP;
    CLOSE mycur;
    SELECT 'match' AS _set, mymatch AS `TeamMatchID`, o.`OccurDate`, DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d') AS `Day`, c.`ShortName` AS `ClubName`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ' + ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = e.`EventID`), '') AS `TeamName`,
        e.`Opponent`, IFNULL(tm.`Venue`, 'home') AS `Venue`, IFNULL(tm.`Competition`, '') AS `Competition`, mysport AS `SportCode`,
        IFNULL(tm.`Periods`, 2) AS `Periods`, IFNULL(tm.`PeriodMinutes`, 45) AS `PeriodMinutes`, IFNULL(tm.`Status`, 'planned') AS `Status`,
        tm.`OurScore`, tm.`TheirScore`, IFNULL(tm.`ScoreText`, '') AS `ScoreText`, mylimit AS `StatsMinAge`,
        IF(EXISTS (SELECT 1 FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch), 1, 0) AS `HasTaps`,
        IF(EXISTS (SELECT 1 FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch AND tp.`Starter` = 1), 1, 0) AS `HasLineup`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
        LEFT JOIN `TeamMatches` tm ON tm.`TeamMatchID` = mymatch
        LIMIT 1;
    SELECT 'players' AS _set, tp.`MemberID`, m.`Name`, m.`Surname`, tp.`ShirtNo`, tp.`Starter`,
        IF(m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, _OccurDate) < mylimit, 1, 0) AS `Young`, IFNULL(rc.`Consent`, 0) AS `Consent`
        FROM `TeamMatchPlayers` tp
        INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
        LEFT JOIN `tmpReportConsent` rc ON rc.`MemberID` = tp.`MemberID`
        WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called'
        ORDER BY 1 - tp.`Starter`, tp.`ShirtNo`, m.`Surname`;
    SELECT 'events' AS _set, x.`ClientID`, x.`Kind`, x.`Side`, x.`Period`, x.`Minute`, x.`MemberID`, x.`InMemberID`, x.`Points`, x.`OwnGoal`, x.`Undone`,
        DATE_FORMAT(x.`TappedAt`, '%Y-%m-%dT%H:%i:%s.%fZ') AS `TappedAt`
        FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch AND x.`Kind` <> 'undo' AND x.`Undone` = 0
        ORDER BY x.`TappedAt`, x.`TeamMatchEventID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpReportConsent`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
