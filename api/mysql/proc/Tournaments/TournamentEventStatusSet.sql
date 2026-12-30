USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEventStatusSet`;
DELIMITER $$
CREATE PROCEDURE `TournamentEventStatusSet`(
    IN _UserID   INT UNSIGNED,
    IN _EventID  INT UNSIGNED,
    IN _Status   VARCHAR(10)        -- 'closed' the entries close now | 'open' open again (before the draw) | 'cancelled'
)
MyProc:BEGIN
    -- THE ENTRIES CLOSE, OPEN AGAIN, OR THE EVENT IS CANCELLED (PLAN §4.21 steps 1-3; task 74): the president or the secretary
    -- (117002). 'closed' from 'open' (the draw may be made; members enter no more), 'open' from 'closed' (members enter again until
    -- the deadline), 'cancelled' from anything but 'finished' (TournamentEventCancelDo: every entry fee back, the courts freed) --
    -- the entrants' adults are told ('tournament_entry', when the club may send). Anything else 118131.
    -- Codes: 117002 | 117003 | 117004 | 118035-118037 | 118130 | 118131.
    -- Sets: event { TournamentEventID, TournamentID, ClubID, Status }, alerts.
    DECLARE myclub, mytournament, mylock, myentry INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE myold VARCHAR(10) DEFAULT NULL;
    DECLARE myname VARCHAR(60) DEFAULT '';
    DECLARE mytname VARCHAR(80) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentEventStatusSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`TournamentID` INTO mytournament FROM `TournamentEvents` e WHERE e.`TournamentEventID` = IFNULL(_EventID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118130 AS exit_code; LEAVE MyProc;
    END IF;
    IF myboard = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Status, '') = 'cancelled' THEN
        -- plan-open: withdraw: an event may always be cancelled, the entry fees go back
        CALL `ClubWriteCheck`(myclub, mycode);
    ELSE
        CALL `ClubFeatureWriteCheck`(myclub, 'tournaments', mycode);
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Status, '') NOT IN ('open', 'closed', 'cancelled') THEN
        SELECT 118131 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT e.`TournamentEventID`, e.`Status`, e.`Name` INTO mylock, myold, myname FROM `TournamentEvents` e WHERE e.`TournamentEventID` = _EventID FOR UPDATE;
    SELECT t.`Name` INTO mytname FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    IF NOT ((_Status = 'closed' AND myold = 'open') OR (_Status = 'open' AND myold = 'closed')
            OR (_Status = 'cancelled' AND myold NOT IN ('finished', 'cancelled'))) THEN
        ROLLBACK;
        SELECT 118131 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF _Status = 'cancelled' THEN
        CALL `TournamentEventCancelDo`(_EventID, _UserID, IFNULL(mybyname, ''));
        IF mysend = 0 THEN
            SET myhr = LEFT(CONCAT('Disciplina ', myname, ' (', mytname, ') je otkazana. Kotizacija je vraćena na vaš račun u klubu.'), 255);
            SET myen = LEFT(CONCAT('The event ', myname, ' (', mytname, ') is cancelled. Its entry fee is back on your club account.'), 255);
            SET myentry = IFNULL((SELECT MIN(en.`EntryID`) FROM `TournamentEntries` en
                                  WHERE en.`TournamentEventID` = _EventID AND en.`Status` IN ('partner', 'entered')), 0);
            WHILE myentry > 0 DO
                CALL `TournamentTellFill`(0, myentry);
                INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                    SELECT DISTINCT t.`UserID`, _UserID, 'tournament_entry', myentry, IF(t.`LangID` = 5, myhr, myen)
                    FROM `tmpTournamentTell` t WHERE t.`UserID` <> _UserID;
                SET myentry = IFNULL((SELECT MIN(en.`EntryID`) FROM `TournamentEntries` en
                                      WHERE en.`TournamentEventID` = _EventID AND en.`Status` IN ('partner', 'entered') AND en.`EntryID` > myentry), 0);
            END WHILE;
        END IF;
    ELSE
        UPDATE `TournamentEvents` SET `Status` = _Status, `UpdatedByUserID` = _UserID WHERE `TournamentEventID` = _EventID;
    END IF;
    COMMIT;
    SELECT 'event' AS _set, _EventID AS `TournamentEventID`, mytournament AS `TournamentID`, myclub AS `ClubID`, _Status AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_entry' AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
