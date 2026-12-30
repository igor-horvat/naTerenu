USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentResultConfirm`;
DELIMITER $$
CREATE PROCEDURE `TournamentResultConfirm`(
    IN _UserID   INT UNSIGNED,
    IN _MatchID  INT UNSIGNED
)
MyProc:BEGIN
    -- POTVRĐUJEM (PLAN §4.21 step 5; task 74): the OTHER side's adult confirms a result waiting for them -- not the side that entered it
    -- (118120); or THE BOARD (the president, the secretary) confirms a waiting or a DISPUTED one (upheld). None waiting: 118152. The
    -- result 'confirmed' ('player' | 'board'), the match 'played', the winner on (TournamentMatchFinish, under the match's row lock).
    -- The side that entered it is told ('tournament_result'); for an upheld dispute both sides.
    -- Codes: 117003 | 117004 | 118035-118037 | 118147 | 118120 | 118152.
    -- Sets: result { ResultID, MatchID, ClubID, Status, WinnerSide, ScoreText }, alerts.
    DECLARE myclub, mytournament, myevent, mylock, myresult INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref, mysides, myentered, myasboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE myrstatus VARCHAR(10) DEFAULT NULL;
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
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentResultConfirm: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`TournamentID`, m.`TournamentEventID` INTO mytournament, myevent FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    CALL `TournamentSidesOf`(_UserID, _MatchID, mysides);
    IF myclub = 0 OR mysee = 0 OR (mysides = 0 AND myboard = 0) THEN
        SELECT 118147 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT e.`Name` INTO myename FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    START TRANSACTION;
    SELECT m.`MatchID`, IFNULL(m.`ResultID`, 0) INTO mylock, myresult FROM `TournamentMatches` m WHERE m.`MatchID` = _MatchID AND m.`Status` = 'ready' FOR UPDATE;
    SELECT r.`Status`, r.`EnteredSide`, r.`ScoreText` INTO myrstatus, myentered, mytext FROM `MatchResults` r WHERE r.`ResultID` = myresult FOR UPDATE;
    IF myrstatus IS NULL OR myrstatus NOT IN ('pending', 'disputed') OR (myrstatus = 'disputed' AND myboard = 0) THEN
        ROLLBACK;
        SELECT 118152 AS exit_code; LEAVE MyProc;
    END IF;
    -- the other side (a guardian of both sides may confirm what they entered for one); else the board, unless it entered it
    IF (myentered = 1 AND mysides & 2) OR (myentered = 2 AND mysides & 1) THEN
        SET myasboard = IF(myrstatus = 'disputed', 1, 0);
    ELSEIF myboard = 1 AND NOT (myentered = 1 AND mysides & 1) AND NOT (myentered = 2 AND mysides & 2) THEN
        SET myasboard = 1;
    ELSE
        ROLLBACK;
        SELECT 118120 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MatchResults` SET `Status` = 'confirmed', `ConfirmedAt` = UTC_TIMESTAMP(), `ConfirmedByUserID` = _UserID, `ConfirmedByName` = IFNULL(mybyname, ''),
            `ConfirmedHow` = IF(myasboard = 1, 'board', 'player'),
            `Decision` = IF(myrstatus = 'disputed', 'upheld', `Decision`), `DecidedAt` = IF(myrstatus = 'disputed', UTC_TIMESTAMP(), `DecidedAt`),
            `DecidedByUserID` = IF(myrstatus = 'disputed', _UserID, `DecidedByUserID`), `DecidedByName` = IF(myrstatus = 'disputed', IFNULL(mybyname, ''), `DecidedByName`)
        WHERE `ResultID` = myresult;
    CALL `TournamentMatchFinish`(_MatchID);
    SELECT TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))),
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), '')))
        INTO myname1, myname2
        FROM `TournamentMatches` m
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        WHERE m.`MatchID` = _MatchID;
    CALL `TournamentTellFill`(_MatchID, 0);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Rezultat potvrđen (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '.'), 255);
    SET myen = LEFT(CONCAT('Result confirmed (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '.'), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT t.`UserID`, _UserID, 'tournament_result', _MatchID, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpTournamentTell` t WHERE mysend = 0 AND (t.`Side` = myentered OR myrstatus = 'disputed' OR myasboard = 1) AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'result' AS _set, r.`ResultID`, _MatchID AS `MatchID`, myclub AS `ClubID`, r.`Status`, r.`WinnerSide`, r.`ScoreText`
        FROM `MatchResults` r WHERE r.`ResultID` = myresult;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_result' AND n.`RefID` = _MatchID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
