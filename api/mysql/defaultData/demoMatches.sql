USE `naTerenu`;
-- Na Terenu DEMO DATA, task 79 -- NK PRIMJER'S U11 MATCHES (the code profile only; loaded by bin/seedDemo.sh after demoTournaments.sql).
-- PLAN §4.24. Two matches of the U11, both by trener1@ (the U11's coach):
--   PLAYED   last Saturday at home, "NK Podravina", made here through ClubEventCreate (no RSVP: the whole list may be picked):
--            the squad (the first nine of the U11 by surname whose certificate is valid on that day), the lineup (a goalkeeper,
--            two defenders, two midfielders, two forwards, two on the bench), the taps as the coach tapped them on the touchline
--            (two halves of 25 minutes, 3:1, a yellow card), the end: the result told to the families once.
--   COMING   demoEvents.sql's match at "NK Varaždin" (the next Saturday): the same nine answered "Dolazim" through the coach (the
--            certificate checked for that day), the squad, the lineup shown at the gathering time, THE CALL SENT (one alert per adult
--            with the gathering time: mama.horvat@, tata.horvat@ and baka.horvat@ for Luka).
-- THROUGH THE REAL PROCS (TeamMatchSave, TeamMatchSquadSet, TeamMatchLineupSet, TeamMatchEventsSave, TeamMatchCallSend; the
-- certificate through MedicalStatusFill as the squad's own check reads it). Runs once: only when NK Primjer has its match and no
-- team match yet. All @naterenu.test.
SET @dm_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dm_ok    = (@dm_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `TeamMatches` WHERE `ClubID` = @dm_club)
                 AND EXISTS (SELECT 1 FROM `Events` WHERE `ClubID` = @dm_club AND `Kind` = 'match' AND `Opponent` = 'NK Varaždin'));
SET @dm_coach = IF(@dm_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test'), 0);
SET @dm_g11   = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @dm_club AND g.`Name` = 'U11');
SET @dm_main  = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @dm_club AND `Name` = 'Glavni teren');

DROP PROCEDURE IF EXISTS `DemoMatchSquadFill`;
DROP PROCEDURE IF EXISTS `DemoMatchSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoMatchSquadFill`(IN _Day DATE)
MyProc:BEGIN
    -- the first nine of the U11 by surname whose certificate is valid (or running out) on _Day, into tmpDemoSquad (Seq 1..9)
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoU11`;
    CREATE TEMPORARY TABLE `tmpDemoU11` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY, `Surname` VARCHAR(100) NOT NULL DEFAULT '') ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpDemoU11` (`MemberID`, `Surname`)
        SELECT m.`MemberID`, m.`Surname` FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
        WHERE mg.`GroupID` = @dm_g11 AND mg.`ToDate` IS NULL AND m.`LeftDate` IS NULL;
    CALL `MedicalMembersReset`();
    INSERT IGNORE INTO `tmpMedMembers` (`MemberID`) SELECT t.`MemberID` FROM `tmpDemoU11` t;
    CALL `MedicalStatusFill`(@dm_club, _Day);
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoSquad`;
    CREATE TEMPORARY TABLE `tmpDemoSquad` (`Seq` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, `MemberID` INT UNSIGNED NOT NULL) ENGINE=InnoDB;
    INSERT INTO `tmpDemoSquad` (`MemberID`)
        SELECT t.`MemberID` FROM `tmpDemoU11` t INNER JOIN `tmpMedStatus` s ON s.`MemberID` = t.`MemberID`
        WHERE s.`Status` IN ('valid', 'expiring') ORDER BY t.`Surname`, t.`MemberID` LIMIT 9;
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoU11`;
END $$

CREATE PROCEDURE `DemoMatchSeed`()
MyProc:BEGIN
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mypast, mynext DATE DEFAULT NULL;
    DECLARE mypastev, mynextev, myseq, mymember, my2, my3, my4, my6 INT UNSIGNED DEFAULT NULL;
    DECLARE mysquad, mylines, mytaps JSON DEFAULT NULL;
    IF IFNULL(@dm_ok, 0) <> 1 OR IFNULL(@dm_coach, 0) = 0 OR @dm_g11 IS NULL THEN
        LEAVE MyProc;
    END IF;
    -- PLAYED: the last Saturday before today (WEEKDAY 5)
    SET mypast = (mytoday - INTERVAL 1 DAY) - INTERVAL ((WEEKDAY(mytoday - INTERVAL 1 DAY) + 2) % 7) DAY;
    CALL `ClubEventCreate`(@dm_coach, @dm_club, 'match', '', JSON_ARRAY(@dm_g11), @dm_main, '', TIMESTAMP(mypast, '10:00:00'), TIMESTAMP(mypast, '11:10:00'),
        45, 0, NULL, 0, 0, 0, 'Prvenstvena utakmica, jesenski dio.', 'NK Podravina');
    SET mypastev = (SELECT MAX(`EventID`) FROM `Events` WHERE `ClubID` = @dm_club AND `Kind` = 'match' AND `Opponent` = 'NK Podravina');
    SET mynextev = (SELECT MIN(`EventID`) FROM `Events` WHERE `ClubID` = @dm_club AND `Kind` = 'match' AND `Opponent` = 'NK Varaždin');
    SET mynext = (SELECT DATE(`StartLocal`) FROM `Events` WHERE `EventID` = mynextev);
    IF mypastev IS NULL OR mynext IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `DemoMatchSquadFill`(mypast);
    IF (SELECT COUNT(*) FROM `tmpDemoSquad`) < 7 THEN
        LEAVE MyProc;
    END IF;
    SET mysquad = (SELECT JSON_ARRAYAGG(s.`MemberID`) FROM `tmpDemoSquad` s);
    SET mylines = (SELECT JSON_ARRAYAGG(JSON_OBJECT('MemberID', s.`MemberID`, 'Starter', IF(s.`Seq` <= 7, 1, 0),
                       'Position', IF(s.`Seq` = 1, 'GK', IF(s.`Seq` <= 3, 'DF', IF(s.`Seq` <= 5, 'MF', IF(s.`Seq` <= 7, 'FW', '')))),
                       'ShirtNo', s.`Seq`, 'Captain', IF(s.`Seq` = 2, 1, 0))) FROM `tmpDemoSquad` s);
    SET my2 = (SELECT s.`MemberID` FROM `tmpDemoSquad` s WHERE s.`Seq` = 2);
    SET my3 = (SELECT s.`MemberID` FROM `tmpDemoSquad` s WHERE s.`Seq` = 3);
    SET my4 = (SELECT s.`MemberID` FROM `tmpDemoSquad` s WHERE s.`Seq` = 4);
    SET my6 = (SELECT s.`MemberID` FROM `tmpDemoSquad` s WHERE s.`Seq` = 6);
    CALL `TeamMatchSave`(@dm_coach, mypastev, mypast, 'home', 'Liga U11 - jesen', 2, 25);
    CALL `TeamMatchSquadSet`(@dm_coach, mypastev, mypast, mysquad, '');
    CALL `TeamMatchLineupSet`(@dm_coach, mypastev, mypast, mylines, 'meet');
    -- the coach's taps on the touchline, in order (Zagreb's clock, stored in UTC)
    SET mytaps = JSON_ARRAY(
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'period_start', 'Side', 'us', 'Period', 1, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:00:30'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'goal', 'Side', 'us', 'Period', 1, 'Minute', 6, 'MemberID', my2, 'Points', 1, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:06:10'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'goal', 'Side', 'them', 'Period', 1, 'Minute', 14, 'Points', 1, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:14:20'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'period_end', 'Side', 'us', 'Period', 1, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:25:40'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'period_start', 'Side', 'us', 'Period', 2, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:35:00'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'sub', 'Side', 'us', 'Period', 2, 'Minute', 30, 'MemberID', my6,
                    'InMemberID', (SELECT s.`MemberID` FROM `tmpDemoSquad` s WHERE s.`Seq` = 8), 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:40:00'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'goal', 'Side', 'us', 'Period', 2, 'Minute', 31, 'MemberID', my4, 'Points', 1, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:41:05'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'yellow', 'Side', 'us', 'Period', 2, 'Minute', 38, 'MemberID', my3, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:48:00'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'goal', 'Side', 'us', 'Period', 2, 'Minute', 44, 'MemberID', my2, 'Points', 1, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '10:54:30'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'period_end', 'Side', 'us', 'Period', 2, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '11:00:20'), 'Europe/Zagreb', 'UTC')),
        JSON_OBJECT('ClientID', UUID(), 'Kind', 'end', 'Side', 'us', 'Period', 2, 'TappedAt', CONVERT_TZ(TIMESTAMP(mypast, '11:00:30'), 'Europe/Zagreb', 'UTC')));
    CALL `TeamMatchEventsSave`(@dm_coach, mypastev, mypast, 0, mytaps);
    -- COMING: the same rule for the next Saturday; "Dolazim" through the coach, then the squad, the lineup and the call
    CALL `DemoMatchSquadFill`(mynext);
    IF (SELECT COUNT(*) FROM `tmpDemoSquad`) < 7 THEN
        LEAVE MyProc;
    END IF;
    SET myseq = 1;
    WHILE myseq <= 9 DO
        SET mymember = (SELECT s.`MemberID` FROM `tmpDemoSquad` s WHERE s.`Seq` = myseq);
        IF mymember IS NOT NULL THEN
            CALL `EventReplySet`(@dm_coach, mynextev, mynext, mymember, 'yes', 'Javio se treneru');
        END IF;
        SET myseq = myseq + 1;
    END WHILE;
    SET mysquad = (SELECT JSON_ARRAYAGG(s.`MemberID`) FROM `tmpDemoSquad` s);
    SET mylines = (SELECT JSON_ARRAYAGG(JSON_OBJECT('MemberID', s.`MemberID`, 'Starter', IF(s.`Seq` <= 7, 1, 0),
                       'Position', IF(s.`Seq` = 1, 'GK', IF(s.`Seq` <= 3, 'DF', IF(s.`Seq` <= 5, 'MF', IF(s.`Seq` <= 7, 'FW', '')))),
                       'ShirtNo', s.`Seq`, 'Captain', IF(s.`Seq` = 2, 1, 0))) FROM `tmpDemoSquad` s);
    CALL `TeamMatchSave`(@dm_coach, mynextev, mynext, 'away', 'Liga U11 - jesen', 2, 25);
    CALL `TeamMatchSquadSet`(@dm_coach, mynextev, mynext, mysquad, '');
    CALL `TeamMatchLineupSet`(@dm_coach, mynextev, mynext, mylines, 'meet');
    CALL `TeamMatchCallSend`(@dm_coach, mynextev, mynext);
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoSquad`;
    SET @dm_past = mypastev;
    SET @dm_next = mynextev;
END $$
DELIMITER ;
CALL `DemoMatchSeed`();
DROP PROCEDURE IF EXISTS `DemoMatchSeed`;
DROP PROCEDURE IF EXISTS `DemoMatchSquadFill`;

SELECT IF(@dm_ok AND (SELECT COUNT(*) FROM `TeamMatches` WHERE `ClubID` = @dm_club) = 2
          AND (SELECT COUNT(*) FROM `TeamMatches` WHERE `EventID` = @dm_past AND `Status` = 'finished' AND `OurScore` = 3 AND `TheirScore` = 1) = 1
          AND (SELECT COUNT(*) FROM `TeamMatches` tm INNER JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = tm.`TeamMatchID`
               WHERE tm.`EventID` = @dm_next AND tp.`Status` = 'called' AND tp.`ToldAt` IS NOT NULL) >= 7,
          'demo matches loaded', 'demo matches NOT loaded: NK Primjer is not there, has no match, or has a team match') AS `Result`;
