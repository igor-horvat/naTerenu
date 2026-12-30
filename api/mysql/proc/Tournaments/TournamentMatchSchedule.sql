USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentMatchSchedule`;
DELIMITER $$
CREATE PROCEDURE `TournamentMatchSchedule`(
    IN _UserID      INT UNSIGNED,
    IN _MatchID     INT UNSIGNED,
    IN _PlaceID     INT UNSIGNED,      -- a court of the club, or 0 = a time only (no court held)
    IN _StartLocal  DATETIME,          -- Zagreb's wall clock, on the 15-minute grid; NULL = take the match off the order of play
    IN _NotBefore   TINYINT UNSIGNED   -- 1 = "ne prije 10:00": the match follows the court's earlier one, not before this time
)
MyProc:BEGIN
    -- THE ORDER OF PLAY (PLAN §4.21 step 4; task 74): srv's Raspored mečeva. WHO: the president or the secretary (117002). A match not
    -- played yet (118150: a played match or a bye stays where it was). THE VALUES (118149): a court of the club (Kind court, active),
    -- a time on the 15-minute grid within the tournament's days. A MATCH ON A COURT HOLDS IT THROUGH TASK 70'S BLOCKS: one CourtBlocks
    -- row of its own (TournamentMatchID; the span = the tournament's MatchMinutes; "Turnir: <disciplina>"), the old one removed when it
    -- moves. A COURT ALREADY TAKEN by a club event, a lesson or another block is refused (118148, from CourtBusyFill, the one place
    -- "is this court free" is read); ITS BOOKINGS ARE OFFERED FOR CANCELLING, as an event's clash is: with a booking under the span
    -- nothing is written and the answer is match { Scheduled 0 } with 'bookingClashes' -- the API cancels them with the board's reason
    -- (BookingCancel, waived) when asked and calls again. Under the court's row lock (as BookingCreate). THE PLAYERS' ADULTS GET
    -- 'tournament_match' and a push when the tournament is published and the club may send.
    -- Codes: 117002 | 117003 | 117004 | 118035-118037 | 118147 | 118148 | 118149 | 118150.
    -- Sets: match { MatchID, ClubID, Scheduled, PlaceID, StartLocal, BlockID }, bookingClashes, alerts.
    DECLARE myclub, mytournament, myevent, mylock, myblock, myoldblock, mynewblock INT UNSIGNED DEFAULT 0;
    DECLARE myplace INT UNSIGNED DEFAULT NULLIF(IFNULL(_PlaceID, 0), 0);
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE mymstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mytstatus VARCHAR(10) DEFAULT '';
    DECLARE mystartday, myendday DATE DEFAULT NULL;
    DECLARE myminutes SMALLINT UNSIGNED DEFAULT 90;
    DECLARE myend DATETIME DEFAULT NULL;
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mytname VARCHAR(80) DEFAULT '';
    DECLARE mycourt VARCHAR(100) DEFAULT '';
    DECLARE myround TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystage VARCHAR(10) DEFAULT '';
    DECLARE myname1, myname2 VARCHAR(210) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mywhen VARCHAR(40) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentMatchSchedule: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`TournamentID`, m.`TournamentEventID` INTO mytournament, myevent FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118147 AS exit_code; LEAVE MyProc;
    END IF;
    IF myboard = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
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
    SELECT t.`StartDate`, t.`EndDate`, t.`MatchMinutes`, t.`Name`, t.`Status` INTO mystartday, myendday, myminutes, mytname, mytstatus
        FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    SELECT e.`Name` INTO myename FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    IF _StartLocal IS NOT NULL AND (DATE(_StartLocal) NOT BETWEEN mystartday AND myendday OR MINUTE(_StartLocal) MOD 15 <> 0 OR SECOND(_StartLocal) <> 0) THEN
        SELECT 118149 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL AND (_StartLocal IS NULL
            OR NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myplace AND p.`ClubID` = myclub AND p.`Kind` = 'court' AND p.`Active` = 1)) THEN
        SELECT 118149 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL THEN
        CALL `ClubFeatureCheck`(myclub, 'courts', mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        SELECT p.`Name` INTO mycourt FROM `Places` p WHERE p.`PlaceID` = myplace;
    END IF;
    SET myend = IF(_StartLocal IS NULL, NULL, _StartLocal + INTERVAL myminutes MINUTE);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    IF myplace IS NOT NULL THEN
        CALL `CourtBusyFill`(myclub, DATE(_StartLocal), DATE(myend));
    END IF;
    START TRANSACTION;
    IF myplace IS NOT NULL THEN
        SELECT p.`PlaceID` INTO mylock FROM `Places` p WHERE p.`PlaceID` = myplace FOR UPDATE;
    END IF;
    SELECT m.`Status`, IFNULL(m.`BlockID`, 0), m.`Round`, m.`Stage` INTO mymstatus, myoldblock, myround, mystage
        FROM `TournamentMatches` m WHERE m.`MatchID` = _MatchID FOR UPDATE;
    IF mymstatus NOT IN ('waiting', 'ready') THEN
        ROLLBACK;
        SELECT 118150 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL THEN
        -- an event, a lesson or another block on that court then: refused
        IF EXISTS (SELECT 1 FROM `tmpCourtBusy` b WHERE b.`PlaceID` = myplace AND b.`Kind` IN ('event', 'lesson', 'block')
                     AND NOT (b.`Kind` = 'block' AND b.`RefID` = myoldblock)
                     AND b.`StartLocal` < myend AND b.`EndLocal` > _StartLocal) THEN
            ROLLBACK;
            SELECT 118148 AS exit_code; LEAVE MyProc;
        END IF;
        -- bookings under it: offered for cancelling, nothing written
        IF EXISTS (SELECT 1 FROM `Bookings` b WHERE b.`PlaceID` = myplace AND b.`Status` = 'booked'
                     AND b.`StartLocal` < myend AND b.`EndLocal` > _StartLocal) THEN
            ROLLBACK;
            SELECT 'match' AS _set, _MatchID AS `MatchID`, myclub AS `ClubID`, 0 AS `Scheduled`, myplace AS `PlaceID`,
                   DATE_FORMAT(_StartLocal, '%Y-%m-%d %H:%i') AS `StartLocal`, NULL AS `BlockID`;
            DROP TEMPORARY TABLE IF EXISTS `tmpClashSpans`;
            CREATE TEMPORARY TABLE `tmpClashSpans` ENGINE=InnoDB AS SELECT myplace AS `PlaceID`, _StartLocal AS `StartLocal`, myend AS `EndLocal`;
            CALL `CourtBookingClashesSelect`(myclub);
            SELECT 0 AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;
    IF myoldblock > 0 THEN
        UPDATE `CourtBlocks` SET `RemovedAt` = UTC_TIMESTAMP(), `RemovedByUserID` = _UserID WHERE `BlockID` = myoldblock AND `RemovedAt` IS NULL;
    END IF;
    IF myplace IS NOT NULL THEN
        INSERT INTO `CourtBlocks` (`ClubID`, `PlaceID`, `Reason`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`, `TournamentMatchID`, `CreatedByUserID`)
            VALUES (myclub, myplace, LEFT(CONCAT('Turnir: ', myename), 120), _StartLocal, myend, 0, NULL, _MatchID, _UserID);
        SET mynewblock = LAST_INSERT_ID();
    END IF;
    UPDATE `TournamentMatches` SET `PlaceID` = myplace, `StartLocal` = _StartLocal, `NotBefore` = IF(_StartLocal IS NULL, 0, IF(IFNULL(_NotBefore, 0) = 1, 1, 0)),
            `BlockID` = NULLIF(mynewblock, 0), `ScheduledAt` = IF(_StartLocal IS NULL, NULL, UTC_TIMESTAMP()),
            `ScheduledByUserID` = IF(_StartLocal IS NULL, NULL, _UserID), `ScheduledByName` = IF(_StartLocal IS NULL, '', IFNULL(mybyname, ''))
        WHERE `MatchID` = _MatchID;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF _StartLocal IS NOT NULL AND mysend = 0 AND mytstatus = 'published' THEN
        SELECT TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))),
               TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), '')))
            INTO myname1, myname2
            FROM `TournamentMatches` m
            LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
            LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
            WHERE m.`MatchID` = _MatchID;
        SET mywhen = CONCAT(DAY(_StartLocal), '.', MONTH(_StartLocal), '. ', IF(IFNULL(_NotBefore, 0) = 1, 'ne prije ', ''), DATE_FORMAT(_StartLocal, '%H:%i'));
        SET myhr = LEFT(CONCAT('Vaš meč (', myename, '): ', IF(myname1 = '', '?', myname1), ' – ', IF(myname2 = '', '?', myname2), ', ', mywhen,
                   IF(mycourt <> '', CONCAT(', ', mycourt), ''), '.'), 255);
        SET mywhen = CONCAT(DAY(_StartLocal), '/', MONTH(_StartLocal), ' ', IF(IFNULL(_NotBefore, 0) = 1, 'not before ', ''), DATE_FORMAT(_StartLocal, '%H:%i'));
        SET myen = LEFT(CONCAT('Your match (', myename, '): ', IF(myname1 = '', '?', myname1), ' – ', IF(myname2 = '', '?', myname2), ', ', mywhen,
                   IF(mycourt <> '', CONCAT(', ', mycourt), ''), '.'), 255);
        CALL `TournamentTellFill`(_MatchID, 0);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'tournament_match', _MatchID, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpTournamentTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'match' AS _set, _MatchID AS `MatchID`, myclub AS `ClubID`, 1 AS `Scheduled`, myplace AS `PlaceID`,
           DATE_FORMAT(_StartLocal, '%Y-%m-%d %H:%i') AS `StartLocal`, NULLIF(mynewblock, 0) AS `BlockID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_match' AND n.`RefID` = _MatchID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
