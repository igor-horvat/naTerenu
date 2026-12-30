USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentResultEnter`;
DELIMITER $$
CREATE PROCEDURE `TournamentResultEnter`(
    IN _UserID       INT UNSIGNED,
    IN _MatchID      INT UNSIGNED,
    IN _Kind         VARCHAR(10),       -- 'sets' | 'walkover' | 'retired'
    IN _Sets         JSON,              -- [[6,4],[6,3]] FROM THE FIRST SIDE'S VIEW (Entry1)
    IN _WinnerSide   TINYINT UNSIGNED,  -- a walkover's: 1 the first side, 2 the second
    IN _RetiredSide  TINYINT UNSIGNED   -- 'retired': who gave up
)
MyProc:BEGIN
    -- THE RESULT OF A TOURNAMENT MATCH (PLAN §4.21 step 5; task 74), in task 73's form (MatchScoreCheck: sets, a super tie-break, a
    -- walkover, retired; 118119). WHO: either side's adult (a player or a doubles partner, own or a FULL guardian), or THE REFEREE -- the
    -- president, the secretary or a coach -- from the court side (118147 for anybody else). A match with both sides known and no
    -- result yet (118151). A SIDE'S ENTRY WAITS FOR THE OTHER SIDE 48 HOURS ('pending'; no answer = confirmed by the hourly run), and
    -- the other side's adults get 'tournament_result' and a push. THE REFEREE'S ENTRY IS CONFIRMED AT ONCE ('board') and moves the
    -- bracket (TournamentMatchFinish); it also replaces a side's result still waiting or disputed (that one 'replaced', kept). A player
    -- who is also staff enters as a player. The club active, the feature on.
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118119 | 118147 | 118151.
    -- Sets: result { ResultID, MatchID, ClubID, Status, WinnerSide, ScoreText, ConfirmBy }, alerts.
    DECLARE myclub, mytournament, myevent, mylock, myresult, myold INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref, mysides, myside, mywinner TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mymstatus, myoldstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE myname1, myname2 VARCHAR(210) DEFAULT '';
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentResultEnter: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`TournamentID`, m.`TournamentEventID` INTO mytournament, myevent FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    CALL `TournamentSidesOf`(_UserID, _MatchID, mysides);
    IF myclub = 0 OR mysee = 0 OR (mysides = 0 AND myref = 0) THEN
        SELECT 118147 AS exit_code; LEAVE MyProc;
    END IF;
    -- a player's side (the first side's for a guardian of both); the referee only when acting for neither
    SET myside = IF(mysides & 1, 1, IF(mysides & 2, 2, 0));
    CALL `ClubFeatureWriteCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MatchScoreCheck`(_Kind, _Sets, _WinnerSide, _RetiredSide, mywinner, mytext, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT e.`Name` INTO myename FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    START TRANSACTION;
    SELECT m.`MatchID`, m.`Status`, IFNULL(m.`ResultID`, 0) INTO mylock, mymstatus, myold FROM `TournamentMatches` m WHERE m.`MatchID` = _MatchID FOR UPDATE;
    SELECT r.`Status` INTO myoldstatus FROM `MatchResults` r WHERE r.`ResultID` = myold;
    IF mymstatus <> 'ready' OR (myold > 0 AND myoldstatus = 'confirmed')
       OR (myold > 0 AND myoldstatus IN ('pending', 'disputed') AND myside <> 0) THEN
        ROLLBACK;
        SELECT 118151 AS exit_code; LEAVE MyProc;
    END IF;
    IF myold > 0 AND myoldstatus IN ('pending', 'disputed') THEN
        UPDATE `MatchResults` SET `Status` = 'replaced', `DecidedAt` = UTC_TIMESTAMP(), `DecidedByUserID` = _UserID, `DecidedByName` = IFNULL(mybyname, ''),
                `Decision` = 'replaced'
            WHERE `ResultID` = myold;
    END IF;
    INSERT INTO `MatchResults` (`ClubID`, `Context`, `RefID`, `Kind`, `Sets`, `ScoreText`, `WinnerSide`, `RetiredSide`, `Status`, `EnteredSide`,
            `EnteredByUserID`, `EnteredByName`, `ConfirmBy`, `ConfirmedAt`, `ConfirmedByUserID`, `ConfirmedByName`, `ConfirmedHow`)
        VALUES (myclub, 'tournament', _MatchID, _Kind, IF(_Kind = 'walkover', NULL, _Sets), mytext, mywinner, IF(_Kind = 'retired', _RetiredSide, NULL),
            IF(myside = 0, 'confirmed', 'pending'), myside, _UserID, IFNULL(mybyname, ''),
            IF(myside = 0, NULL, UTC_TIMESTAMP() + INTERVAL 48 HOUR),
            IF(myside = 0, UTC_TIMESTAMP(), NULL), IF(myside = 0, _UserID, NULL), IF(myside = 0, IFNULL(mybyname, ''), ''), IF(myside = 0, 'board', NULL));
    SET myresult = LAST_INSERT_ID();
    UPDATE `TournamentMatches` SET `ResultID` = myresult WHERE `MatchID` = _MatchID;
    IF myside = 0 THEN
        CALL `TournamentMatchFinish`(_MatchID);
    END IF;
    SELECT TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))),
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), '')))
        INTO myname1, myname2
        FROM `TournamentMatches` m
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        WHERE m.`MatchID` = _MatchID;
    CALL `TournamentTellFill`(_MatchID, 0);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF myside = 0 THEN
        SET myhr = LEFT(CONCAT('Rezultat (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '.'), 255);
        SET myen = LEFT(CONCAT('Result (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '.'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'tournament_result', _MatchID, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpTournamentTell` t WHERE t.`UserID` <> _UserID;
    ELSE
        SET myhr = LEFT(CONCAT('Rezultat za potvrdu (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '. Potvrdite ili osporite u 48 sati.'), 255);
        SET myen = LEFT(CONCAT('A result to confirm (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '. Confirm or dispute within 48 hours.'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'tournament_result', _MatchID, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpTournamentTell` t WHERE t.`Side` = IF(myside = 1, 2, 1) AND t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, r.`ResultID`, _MatchID AS `MatchID`, myclub AS `ClubID`, r.`Status`, r.`WinnerSide`, r.`ScoreText`,
           DATE_FORMAT(r.`ConfirmBy`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmBy`
        FROM `MatchResults` r WHERE r.`ResultID` = myresult;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_result' AND n.`RefID` = _MatchID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
