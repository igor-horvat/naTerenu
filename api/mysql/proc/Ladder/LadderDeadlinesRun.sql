USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderDeadlinesRun`;
DELIMITER $$
CREATE PROCEDURE `LadderDeadlinesRun`(
    IN _AsOf  DATETIME,                 -- the step's instant, UTC (NULL = now); its Zagreb day is the step's day
    IN _Only  VARCHAR(10)               -- 'all' (the daily step) | 'confirm' (the hourly run: the 48 hours only)
)
MyProc:BEGIN
    -- THE LADDER'S DEADLINES RUN BY THEMSELVES (PLAN §4.20 steps 3-4, §5.11; task 73): the daily step `ladder` (07:00 Zagreb) and,
    -- for the 48 hours, an hourly run. ACTIVE CLUBS WITH THE FEATURE ON AND IN THEIR PLAN only. IDEMPOTENT: each part changes a status or stamps a
    -- row, so a second run of the same instant does nothing (ladder.db.spec.ts runs it twice). In ladderRules.ts' terms:
    --   1 EXPIRED (expiryOutcome): an open challenge whose last day to answer (AnswerBy) is before the step's day. The ladder's
    --     Unanswered rule: 'loss' -- the challenger takes the place (LadderPlaceSet 'no_answer'), 'nothing' -- no move. Both sides told.
    --   2 LAPSED (lapses): an accepted challenge whose last day to play (PlayBy) is before the step's day with no result entered
    --     (a pending one is confirmed by part 3, a disputed one waits for the board). Nobody moves. Both sides told.
    --   3 CONFIRMED BY TIMEOUT (confirmsByTimeout): a pending result whose 48 hours are over: 'confirmed' ('timeout') and the move
    --     (LadderResultFinish). Both sides told. The only part of the hourly run.
    --   4 REMINDERS ('ladder_deadline', once each): the challenged side on the last day to answer (AnswerRemindedAt); both sides when
    --     the last day to play is two days off or less and no result is in (PlayRemindedAt).
    --   5 THE DROP FOR INACTIVITY (dropDue; off with DropPlaces 0): a player in no live challenge whose last match (or joining) and
    --     last drop are more than DropDays before the step's day drops DropPlaces places (LadderPlaceSet 'inactive'; LastDropAt = the
    --     step's instant), from the top of the ladder down; the player's adults told ('ladder_moved').
    -- Every part works one challenge (or player) at a time under its ladder's row lock, as the requests do.
    -- Sets: alerts, summary { Expired, Lapsed, Confirmed, Reminders, Drops }.
    DECLARE myasof DATETIME DEFAULT IFNULL(_AsOf, UTC_TIMESTAMP());
    DECLARE myday DATE;
    DECLARE myonly VARCHAR(10) DEFAULT IF(IFNULL(_Only, 'all') = 'confirm', 'confirm', 'all');
    DECLARE myclub, myid, myladder, mylock, mychallenger, mychallenged, myresult, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus, myrstatus, myrule VARCHAR(10) DEFAULT '';
    DECLARE myposa, myposb, myfrom, myto, mydropplaces, mycount INT DEFAULT NULL;
    DECLARE mymoved TINYINT UNSIGNED DEFAULT 0;
    DECLARE mynamea, mynameb VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE myplayby DATE DEFAULT NULL;
    DECLARE mylast INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE myexpired, mylapsed, myconfirmed, myreminders, mydrops INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderDeadlinesRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myday = DATE(CONVERT_TZ(myasof, 'UTC', 'Europe/Zagreb'));
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunAlerts`;
    CREATE TEMPORARY TABLE `tmpLadderRunAlerts` (`NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    -- the clubs: active, with the feature on
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunClubs`;
    CREATE TEMPORARY TABLE `tmpLadderRunClubs` (`ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLadderRunClubs` (`ClubID`)
        SELECT DISTINCT l.`ClubID` FROM `Ladders` l INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID` AND c.`Status` = 'active';
    SET myclub = IFNULL((SELECT MIN(t.`ClubID`) FROM `tmpLadderRunClubs` t), 0);
    WHILE myclub > 0 DO
        SET mycode = 0;
        CALL `ClubFeatureCheck`(myclub, 'ladder', mycode);
        IF mycode = 0 THEN
            CALL `ClubPlanCheck`(myclub, 'ladder', mycode);   -- read-only: nothing moves by itself (task 84)
        END IF;
        IF mycode <> 0 THEN
            DELETE FROM `tmpLadderRunClubs` WHERE `ClubID` = myclub;
        END IF;
        SET myclub = IFNULL((SELECT MIN(t.`ClubID`) FROM `tmpLadderRunClubs` t WHERE t.`ClubID` > myclub), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunDue`;
    CREATE TEMPORARY TABLE `tmpLadderRunDue` (`ID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;

    IF myonly = 'all' THEN
        -- 1 EXPIRED
        INSERT IGNORE INTO `tmpLadderRunDue` (`ID`)
            SELECT c.`ChallengeID` FROM `LadderChallenges` c INNER JOIN `tmpLadderRunClubs` k ON k.`ClubID` = c.`ClubID`
            WHERE c.`Status` = 'open' AND c.`AnswerBy` < myday;
        SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t), 0);
        WHILE myid > 0 DO
            SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = myid;
            START TRANSACTION;
            SELECT l.`LadderID`, l.`Unanswered`, l.`Name` INTO mylock, myrule, myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
            SET mystatus = '';
            SELECT c.`Status`, c.`ChallengerID`, c.`ChallengedID` INTO mystatus, mychallenger, mychallenged
                FROM `LadderChallenges` c WHERE c.`ChallengeID` = myid FOR UPDATE;
            IF mystatus = 'open' THEN
                SET myposa = NULL, myposb = NULL, mymoved = 0;
                SELECT p.`Position`, p.`Name` INTO myposa, mynamea FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenger;
                SELECT p.`Position`, p.`Name` INTO myposb, mynameb FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenged;
                IF myrule = 'loss' AND myposa IS NOT NULL AND myposb IS NOT NULL AND myposa > myposb THEN
                    CALL `LadderPlaceSet`(myladder, mychallenger, myposb, 'no_answer', myid, NULL, '', '');
                    SET mymoved = 1;
                END IF;
                UPDATE `LadderChallenges` SET `Status` = 'expired', `Live` = 0, `Outcome` = IF(myrule = 'loss', 'challenger', ''), `Moved` = mymoved,
                        `ClosedAt` = UTC_TIMESTAMP()
                    WHERE `ChallengeID` = myid;
                SET myhr = LEFT(CONCAT('Izazov je istekao bez odgovora (', myladdername, '): ', mynamea, ' – ', mynameb, '. ',
                           IF(mymoved = 1, CONCAT(mynamea, ' je sada ', myposb, '. na rang-listi.'), 'Rang-lista se ne mijenja.')), 255);
                SET myen = LEFT(CONCAT('The challenge expired unanswered (', myladdername, '): ', mynamea, ' – ', mynameb, '. ',
                           IF(mymoved = 1, CONCAT(mynamea, ' is now number ', myposb, ' on the ladder.'), 'The ladder does not change.')), 255);
                CALL `LadderTellFill`(myid);
                SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
                INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                    SELECT DISTINCT t.`UserID`, NULL, 'ladder_deadline', myid, IF(t.`LangID` = 5, myhr, myen) FROM `tmpLadderTell` t;
                INSERT IGNORE INTO `tmpLadderRunAlerts` (`NotificationID`)
                    SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'ladder_deadline' AND n.`RefID` = myid;
                SET myexpired = myexpired + 1;
            END IF;
            COMMIT;
            SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t WHERE t.`ID` > myid), 0);
        END WHILE;

        -- 2 LAPSED
        DELETE FROM `tmpLadderRunDue`;
        INSERT IGNORE INTO `tmpLadderRunDue` (`ID`)
            SELECT c.`ChallengeID` FROM `LadderChallenges` c INNER JOIN `tmpLadderRunClubs` k ON k.`ClubID` = c.`ClubID`
            LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
            WHERE c.`Status` = 'accepted' AND c.`PlayBy` < myday AND (r.`ResultID` IS NULL OR r.`Status` IN ('replaced', 'void'));
        SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t), 0);
        WHILE myid > 0 DO
            SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = myid;
            START TRANSACTION;
            SELECT l.`LadderID`, l.`Name` INTO mylock, myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
            SET mystatus = '', myrstatus = '';
            SELECT c.`Status`, IFNULL(r.`Status`, '') INTO mystatus, myrstatus
                FROM `LadderChallenges` c LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
                WHERE c.`ChallengeID` = myid FOR UPDATE;
            IF mystatus = 'accepted' AND myrstatus IN ('', 'replaced', 'void') THEN
                UPDATE `LadderChallenges` SET `Status` = 'lapsed', `Live` = 0, `ClosedAt` = UTC_TIMESTAMP() WHERE `ChallengeID` = myid;
                SELECT pa.`Name`, pb.`Name` INTO mynamea, mynameb FROM `LadderChallenges` c
                    INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
                    WHERE c.`ChallengeID` = myid;
                SET myhr = LEFT(CONCAT('Izazov nije odigran do roka (', myladdername, '): ', mynamea, ' – ', mynameb, '. Rang-lista se ne mijenja.'), 255);
                SET myen = LEFT(CONCAT('The challenge was not played in time (', myladdername, '): ', mynamea, ' – ', mynameb, '. The ladder does not change.'), 255);
                CALL `LadderTellFill`(myid);
                SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
                INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                    SELECT DISTINCT t.`UserID`, NULL, 'ladder_deadline', myid, IF(t.`LangID` = 5, myhr, myen) FROM `tmpLadderTell` t;
                INSERT IGNORE INTO `tmpLadderRunAlerts` (`NotificationID`)
                    SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'ladder_deadline' AND n.`RefID` = myid;
                SET mylapsed = mylapsed + 1;
            END IF;
            COMMIT;
            SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t WHERE t.`ID` > myid), 0);
        END WHILE;
    END IF;

    -- 3 CONFIRMED BY TIMEOUT (the 48 hours)
    DELETE FROM `tmpLadderRunDue`;
    INSERT IGNORE INTO `tmpLadderRunDue` (`ID`)
        SELECT c.`ChallengeID` FROM `LadderChallenges` c INNER JOIN `tmpLadderRunClubs` k ON k.`ClubID` = c.`ClubID`
        INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        WHERE c.`Status` = 'accepted' AND r.`Status` = 'pending' AND r.`ConfirmBy` <= myasof;
    SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t), 0);
    WHILE myid > 0 DO
        SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = myid;
        START TRANSACTION;
        SELECT l.`LadderID`, l.`Name` INTO mylock, myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
        SET myrstatus = '', myresult = 0;
        SELECT r.`ResultID`, r.`Status`, r.`ScoreText` INTO myresult, myrstatus, mytext
            FROM `LadderChallenges` c INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
            WHERE c.`ChallengeID` = myid AND c.`Status` = 'accepted' AND r.`ConfirmBy` <= myasof FOR UPDATE;
        IF myrstatus = 'pending' THEN
            UPDATE `MatchResults` SET `Status` = 'confirmed', `ConfirmedAt` = UTC_TIMESTAMP(), `ConfirmedHow` = 'timeout' WHERE `ResultID` = myresult;
            CALL `LadderResultFinish`(myid);
            SELECT c.`Moved`, pa.`Name`, pb.`Name`, pa.`Position` INTO mymoved, mynamea, mynameb, myposa FROM `LadderChallenges` c
                INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
                WHERE c.`ChallengeID` = myid;
            SET myhr = LEFT(CONCAT('Rezultat je potvrđen nakon 48 sati (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '.',
                       IF(mymoved = 1, CONCAT(' ', mynamea, ' je sada ', myposa, '.'), '')), 255);
            SET myen = LEFT(CONCAT('The result was confirmed after 48 hours (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '.',
                       IF(mymoved = 1, CONCAT(' ', mynamea, ' is now number ', myposa, '.'), '')), 255);
            CALL `LadderTellFill`(myid);
            SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT DISTINCT t.`UserID`, NULL, 'ladder_result', myid, IF(t.`LangID` = 5, myhr, myen) FROM `tmpLadderTell` t;
            INSERT IGNORE INTO `tmpLadderRunAlerts` (`NotificationID`)
                SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'ladder_result' AND n.`RefID` = myid;
            SET myconfirmed = myconfirmed + 1;
        END IF;
        COMMIT;
        SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t WHERE t.`ID` > myid), 0);
    END WHILE;

    IF myonly = 'all' THEN
        -- 4a THE LAST DAY TO ANSWER: the challenged side
        DELETE FROM `tmpLadderRunDue`;
        INSERT IGNORE INTO `tmpLadderRunDue` (`ID`)
            SELECT c.`ChallengeID` FROM `LadderChallenges` c INNER JOIN `tmpLadderRunClubs` k ON k.`ClubID` = c.`ClubID`
            WHERE c.`Status` = 'open' AND c.`AnswerBy` = myday AND c.`AnswerRemindedAt` IS NULL;
        SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t), 0);
        WHILE myid > 0 DO
            START TRANSACTION;
            SET mystatus = '';
            SELECT c.`Status`, l.`Name`, pa.`Name`, pb.`Name` INTO mystatus, myladdername, mynamea, mynameb
                FROM `LadderChallenges` c INNER JOIN `Ladders` l ON l.`LadderID` = c.`LadderID`
                INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
                WHERE c.`ChallengeID` = myid AND c.`AnswerRemindedAt` IS NULL FOR UPDATE;
            IF mystatus = 'open' THEN
                UPDATE `LadderChallenges` SET `AnswerRemindedAt` = UTC_TIMESTAMP() WHERE `ChallengeID` = myid;
                SET myhr = LEFT(CONCAT('Danas je zadnji dan za odgovor na izazov (', myladdername, '): ', mynamea, ' izaziva ', mynameb, '.'), 255);
                SET myen = LEFT(CONCAT('Today is the last day to answer the challenge (', myladdername, '): ', mynamea, ' challenges ', mynameb, '.'), 255);
                CALL `LadderTellFill`(myid);
                SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
                INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                    SELECT t.`UserID`, NULL, 'ladder_deadline', myid, IF(t.`LangID` = 5, myhr, myen) FROM `tmpLadderTell` t WHERE t.`Side` = 2;
                INSERT IGNORE INTO `tmpLadderRunAlerts` (`NotificationID`)
                    SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'ladder_deadline' AND n.`RefID` = myid;
                SET myreminders = myreminders + 1;
            END IF;
            COMMIT;
            SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t WHERE t.`ID` > myid), 0);
        END WHILE;

        -- 4b THE LAST DAY TO PLAY IS NEAR (two days or less): both sides, while no result is in
        DELETE FROM `tmpLadderRunDue`;
        INSERT IGNORE INTO `tmpLadderRunDue` (`ID`)
            SELECT c.`ChallengeID` FROM `LadderChallenges` c INNER JOIN `tmpLadderRunClubs` k ON k.`ClubID` = c.`ClubID`
            LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
            WHERE c.`Status` = 'accepted' AND c.`PlayRemindedAt` IS NULL AND c.`PlayBy` >= myday AND c.`PlayBy` <= myday + INTERVAL 2 DAY
              AND (r.`ResultID` IS NULL OR r.`Status` IN ('replaced', 'void'));
        SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t), 0);
        WHILE myid > 0 DO
            START TRANSACTION;
            SET mystatus = '';
            SELECT c.`Status`, c.`PlayBy`, l.`Name`, pa.`Name`, pb.`Name` INTO mystatus, myplayby, myladdername, mynamea, mynameb
                FROM `LadderChallenges` c INNER JOIN `Ladders` l ON l.`LadderID` = c.`LadderID`
                INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
                WHERE c.`ChallengeID` = myid AND c.`PlayRemindedAt` IS NULL FOR UPDATE;
            IF mystatus = 'accepted' THEN
                UPDATE `LadderChallenges` SET `PlayRemindedAt` = UTC_TIMESTAMP() WHERE `ChallengeID` = myid;
                SET myhr = LEFT(CONCAT('Izazov treba odigrati do ', DATE_FORMAT(myplayby, '%e.%c.'), ' (', myladdername, '): ', mynamea, ' – ', mynameb,
                           '. Nakon toga ne vrijedi.'), 255);
                SET myen = LEFT(CONCAT('Play the challenge by ', DATE_FORMAT(myplayby, '%e/%c'), ' (', myladdername, '): ', mynamea, ' – ', mynameb,
                           '. After that it lapses.'), 255);
                CALL `LadderTellFill`(myid);
                SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
                INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                    SELECT DISTINCT t.`UserID`, NULL, 'ladder_deadline', myid, IF(t.`LangID` = 5, myhr, myen) FROM `tmpLadderTell` t;
                INSERT IGNORE INTO `tmpLadderRunAlerts` (`NotificationID`)
                    SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'ladder_deadline' AND n.`RefID` = myid;
                SET myreminders = myreminders + 1;
            END IF;
            COMMIT;
            SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpLadderRunDue` t WHERE t.`ID` > myid), 0);
        END WHILE;

        -- 5 THE DROP FOR INACTIVITY, ladder by ladder, from the top down
        DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunLadders`;
        CREATE TEMPORARY TABLE `tmpLadderRunLadders` (`LadderID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
        INSERT IGNORE INTO `tmpLadderRunLadders` (`LadderID`)
            SELECT l.`LadderID` FROM `Ladders` l INNER JOIN `tmpLadderRunClubs` k ON k.`ClubID` = l.`ClubID`
            WHERE l.`Status` = 'open' AND l.`DropPlaces` > 0;
        SET myladder = IFNULL((SELECT MIN(t.`LadderID`) FROM `tmpLadderRunLadders` t), 0);
        WHILE myladder > 0 DO
            START TRANSACTION;
            SELECT l.`LadderID`, l.`Name`, l.`DropPlaces` INTO mylock, myladdername, mydropplaces FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
            -- who is due, by their place NOW (a drop moves the ones below up, so the list is taken once, before any move)
            DELETE FROM `tmpLadderRunDue`;
            INSERT IGNORE INTO `tmpLadderRunDue` (`ID`)
                SELECT p.`LadderPlayerID` FROM `LadderPlayers` p INNER JOIN `Ladders` l ON l.`LadderID` = p.`LadderID`
                WHERE p.`LadderID` = myladder AND p.`Status` = 'active' AND p.`Position` IS NOT NULL
                  AND DATE(CONVERT_TZ(GREATEST(IFNULL(p.`LastPlayedAt`, p.`JoinedAt`), IFNULL(p.`LastDropAt`, p.`JoinedAt`)), 'UTC', 'Europe/Zagreb'))
                      + INTERVAL l.`DropDays` DAY < myday
                  AND NOT EXISTS (SELECT 1 FROM `LadderChallenges` c WHERE c.`Live` = 1 AND (c.`ChallengerID` = p.`LadderPlayerID` OR c.`ChallengedID` = p.`LadderPlayerID`));
            -- from the top: the player who is highest now goes first
            SET myid = IFNULL((SELECT t.`ID` FROM `tmpLadderRunDue` t INNER JOIN `LadderPlayers` p ON p.`LadderPlayerID` = t.`ID` ORDER BY p.`Position` LIMIT 1), 0);
            WHILE myid > 0 DO
                SELECT p.`Position`, p.`Name`, IFNULL(p.`MemberID`, 0) INTO myfrom, mynamea, mymember FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = myid;
                SELECT COUNT(*) INTO mycount FROM `LadderPlayers` p WHERE p.`LadderID` = myladder AND p.`Position` IS NOT NULL;
                SET myto = LEAST(myfrom + mydropplaces, mycount);
                UPDATE `LadderPlayers` SET `LastDropAt` = myasof WHERE `LadderPlayerID` = myid;
                IF myto > myfrom THEN
                    CALL `LadderPlaceSet`(myladder, myid, myto, 'inactive', NULL, NULL, '', '');
                    DROP TEMPORARY TABLE IF EXISTS `tmpLadderTell`;
                    CREATE TEMPORARY TABLE `tmpLadderTell` (`UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY, `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5) ENGINE=InnoDB;
                    INSERT IGNORE INTO `tmpLadderTell` (`UserID`, `LangID`)
                        SELECT u.`UserID`, u.`LangID` FROM `ClubMembers` m INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
                        INNER JOIN `Users` u ON u.`UserID` = pe.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1 WHERE m.`MemberID` = mymember;
                    INSERT IGNORE INTO `tmpLadderTell` (`UserID`, `LangID`)
                        SELECT u.`UserID`, u.`LangID` FROM `ClubMembers` m
                        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
                        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1 WHERE m.`MemberID` = mymember;
                    SET myhr = LEFT(CONCAT('Rang-lista ', myladdername, ': bez meča duže od dopuštenog, ', mynamea, ' pada s ', myfrom, '. na ', myto, '. mjesto.'), 255);
                    SET myen = LEFT(CONCAT('Ladder ', myladdername, ': no match for too long, ', mynamea, ' drops from ', myfrom, ' to ', myto, '.'), 255);
                    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
                    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                        SELECT t.`UserID`, NULL, 'ladder_moved', myladder, IF(t.`LangID` = 5, myhr, myen) FROM `tmpLadderTell` t;
                    INSERT IGNORE INTO `tmpLadderRunAlerts` (`NotificationID`)
                        SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'ladder_moved' AND n.`RefID` = myladder;
                    SET mydrops = mydrops + 1;
                END IF;
                DELETE FROM `tmpLadderRunDue` WHERE `ID` = myid;
                SET myid = IFNULL((SELECT t.`ID` FROM `tmpLadderRunDue` t INNER JOIN `LadderPlayers` p ON p.`LadderPlayerID` = t.`ID` ORDER BY p.`Position` LIMIT 1), 0);
            END WHILE;
            COMMIT;
            SET myladder = IFNULL((SELECT MIN(t.`LadderID`) FROM `tmpLadderRunLadders` t WHERE t.`LadderID` > myladder), 0);
        END WHILE;
        DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunLadders`;
    END IF;

    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n INNER JOIN `tmpLadderRunAlerts` a ON a.`NotificationID` = n.`NotificationID`
        ORDER BY n.`NotificationID`;
    SELECT 'summary' AS _set, myexpired AS `Expired`, mylapsed AS `Lapsed`, myconfirmed AS `Confirmed`, myreminders AS `Reminders`, mydrops AS `Drops`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunAlerts`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunClubs`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderRunDue`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
