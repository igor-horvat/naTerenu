USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentResultsRun`;
DELIMITER $$
CREATE PROCEDURE `TournamentResultsRun`(
    IN _AsOf DATETIME                   -- the run's instant, UTC (NULL = now)
)
MyProc:BEGIN
    -- THE 48 HOURS RUN BY THEMSELVES (PLAN §4.21 step 5, §5.11; task 74): the hourly job `tournament-confirm`. A side's result still
    -- 'pending' when its ConfirmBy has passed is 'confirmed' ('timeout'), the match 'played', the winner on (TournamentMatchFinish);
    -- both sides told ('tournament_result'). ACTIVE CLUBS WITH THE FEATURE ON AND IN THEIR PLAN only. IDEMPOTENT: a second run of the same instant
    -- finds nothing pending (tournaments.db.spec.ts runs it twice). One match at a time under its row lock, as the requests do.
    -- Sets: alerts, summary { Confirmed }.
    DECLARE myasof DATETIME DEFAULT IFNULL(_AsOf, UTC_TIMESTAMP());
    DECLARE myclub, myid, mylock, myresult, myevent INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrstatus VARCHAR(10) DEFAULT '';
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE myname1, myname2 VARCHAR(210) DEFAULT '';
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mylast INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE myconfirmed INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentResultsRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentRunAlerts`;
    CREATE TEMPORARY TABLE `tmpTournamentRunAlerts` (`NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentRunClubs`;
    CREATE TEMPORARY TABLE `tmpTournamentRunClubs` (`ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpTournamentRunClubs` (`ClubID`)
        SELECT DISTINCT t.`ClubID` FROM `Tournaments` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` AND c.`Status` = 'active'
        WHERE t.`Status` = 'published';
    SET myclub = IFNULL((SELECT MIN(t.`ClubID`) FROM `tmpTournamentRunClubs` t), 0);
    WHILE myclub > 0 DO
        SET mycode = 0;
        CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
        IF mycode = 0 THEN
            CALL `ClubPlanCheck`(myclub, 'tournaments', mycode);   -- read-only: nothing moves by itself (task 84)
        END IF;
        IF mycode <> 0 THEN
            DELETE FROM `tmpTournamentRunClubs` WHERE `ClubID` = myclub;
        END IF;
        SET myclub = IFNULL((SELECT MIN(t.`ClubID`) FROM `tmpTournamentRunClubs` t WHERE t.`ClubID` > myclub), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentRunDue`;
    CREATE TEMPORARY TABLE `tmpTournamentRunDue` (`ID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpTournamentRunDue` (`ID`)
        SELECT m.`MatchID` FROM `TournamentMatches` m INNER JOIN `tmpTournamentRunClubs` k ON k.`ClubID` = m.`ClubID`
        INNER JOIN `MatchResults` r ON r.`ResultID` = m.`ResultID`
        WHERE m.`Status` = 'ready' AND r.`Status` = 'pending' AND r.`ConfirmBy` <= myasof;
    SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpTournamentRunDue` t), 0);
    WHILE myid > 0 DO
        START TRANSACTION;
        SET myrstatus = '', myresult = 0;
        SELECT m.`MatchID`, IFNULL(m.`ResultID`, 0), m.`TournamentEventID` INTO mylock, myresult, myevent
            FROM `TournamentMatches` m WHERE m.`MatchID` = myid AND m.`Status` = 'ready' FOR UPDATE;
        SELECT r.`Status`, r.`ScoreText` INTO myrstatus, mytext FROM `MatchResults` r WHERE r.`ResultID` = myresult AND r.`ConfirmBy` <= myasof FOR UPDATE;
        IF myrstatus = 'pending' THEN
            UPDATE `MatchResults` SET `Status` = 'confirmed', `ConfirmedAt` = UTC_TIMESTAMP(), `ConfirmedHow` = 'timeout' WHERE `ResultID` = myresult;
            CALL `TournamentMatchFinish`(myid);
            SELECT e.`Name` INTO myename FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
            SELECT TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))),
                   TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), '')))
                INTO myname1, myname2
                FROM `TournamentMatches` m
                LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
                LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
                WHERE m.`MatchID` = myid;
            SET myhr = LEFT(CONCAT('Rezultat je potvrđen nakon 48 sati (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '.'), 255);
            SET myen = LEFT(CONCAT('The result was confirmed after 48 hours (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '.'), 255);
            CALL `TournamentTellFill`(myid, 0);
            SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylast FROM `Notifications` n;
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT DISTINCT t.`UserID`, NULL, 'tournament_result', myid, IF(t.`LangID` = 5, myhr, myen) FROM `tmpTournamentTell` t;
            INSERT IGNORE INTO `tmpTournamentRunAlerts` (`NotificationID`)
                SELECT n.`NotificationID` FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'tournament_result' AND n.`RefID` = myid;
            SET myconfirmed = myconfirmed + 1;
        END IF;
        COMMIT;
        SET myid = IFNULL((SELECT MIN(t.`ID`) FROM `tmpTournamentRunDue` t WHERE t.`ID` > myid), 0);
    END WHILE;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n INNER JOIN `tmpTournamentRunAlerts` a ON a.`NotificationID` = n.`NotificationID` ORDER BY n.`NotificationID`;
    SELECT 'summary' AS _set, myconfirmed AS `Confirmed`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentRunAlerts`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentRunClubs`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentRunDue`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
