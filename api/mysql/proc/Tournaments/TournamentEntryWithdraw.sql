USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEntryWithdraw`;
DELIMITER $$
CREATE PROCEDURE `TournamentEntryWithdraw`(
    IN _UserID   INT UNSIGNED,
    IN _EntryID  INT UNSIGNED,
    IN _Reason   VARCHAR(200),
    IN _Waive    TINYINT UNSIGNED     -- the board, once the entries are closed: take the fee back too
)
MyProc:BEGIN
    -- AN ENTRY WITHDRAWN (PLAN §4.21 step 2; task 74). A PLAYER'S ADULT (the player, the partner, by the own account or as a FULL
    -- guardian) while the entries are open and the deadline has not passed: 'withdrawn', the fee taken back. THE PRESIDENT OR THE
    -- SECRETARY until the draw, WITH A REASON (118121): the fee taken back while the entries are open, after that only with _Waive (a
    -- late withdrawal pays, as a late cancel of a court); the entry's adults are told ('tournament_entry'). AFTER THE DRAW nobody
    -- withdraws: the board enters a walkover for the match (118140). Never deleted: who, when and why stay with it.
    -- Codes: 117003 | 117004 | 118035-118037 | 118121 | 118138 | 118140.
    -- Sets: entry { EntryID, TournamentEventID, ClubID, Status, FeeBack }, alerts.
    DECLARE myclub, mytournament, myevent, mymemberclub, mylock, mycharge, mypcharge INT UNSIGNED DEFAULT 0;
    DECLARE mymember, mypartner INT UNSIGNED DEFAULT NULL;
    DECLARE mysee, mystaff, myboard, myref, myplayer, myback, myasboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE myentrystatus, myestatus VARCHAR(10) DEFAULT '';
    DECLARE mydeadline DATE DEFAULT NULL;
    DECLARE myreason VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 200);
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mytname VARCHAR(80) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentEntryWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT en.`TournamentID`, en.`TournamentEventID`, en.`MemberID`, en.`PartnerMemberID` INTO mytournament, myevent, mymember, mypartner
        FROM `TournamentEntries` en WHERE en.`EntryID` = IFNULL(_EntryID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118138 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymember IS NOT NULL THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN SET myplayer = 1; END IF;
    END IF;
    IF mypartner IS NOT NULL THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, mypartner, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN SET myplayer = 1; END IF;
    END IF;
    IF myplayer = 0 AND myboard = 0 THEN
        SELECT 118138 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: an entry may always be taken back
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    SELECT e.`Name`, e.`EntryDeadline` INTO myename, mydeadline FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    SELECT t.`Name` INTO mytname FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT e.`TournamentEventID`, e.`Status` INTO mylock, myestatus FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent FOR UPDATE;
    SELECT en.`Status`, IFNULL(en.`ChargeID`, 0), IFNULL(en.`PartnerChargeID`, 0) INTO myentrystatus, mycharge, mypcharge
        FROM `TournamentEntries` en WHERE en.`EntryID` = _EntryID FOR UPDATE;
    IF myentrystatus NOT IN ('partner', 'entered') OR myestatus NOT IN ('open', 'closed') THEN
        ROLLBACK;
        SELECT 118140 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplayer = 1 AND myestatus = 'open' AND mytoday <= mydeadline THEN
        SET myback = 1;
    ELSEIF myboard = 1 THEN
        IF CHAR_LENGTH(myreason) < 3 THEN
            ROLLBACK;
            SELECT 118121 AS exit_code; LEAVE MyProc;
        END IF;
        SET myasboard = 1;
        SET myback = IF((myestatus = 'open' AND mytoday <= mydeadline) OR IFNULL(_Waive, 0) = 1, 1, 0);
    ELSE
        ROLLBACK;
        SELECT 118140 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `TournamentEntries` SET `Status` = 'withdrawn', `Seed` = NULL, `WithdrawnAt` = UTC_TIMESTAMP(), `WithdrawnByUserID` = _UserID,
            `WithdrawnByName` = IFNULL(mybyname, ''), `WithdrawnReason` = myreason
        WHERE `EntryID` = _EntryID;
    IF myback = 1 AND mycharge > 0 THEN
        CALL `CourtChargeDrop`(mycharge, LEFT(CONCAT('Prijava za turnir povučena', IF(myreason <> '', CONCAT(': ', myreason), '.')), 300), _UserID, IFNULL(mybyname, ''));
    END IF;
    IF myback = 1 AND mypcharge > 0 THEN
        CALL `CourtChargeDrop`(mypcharge, LEFT(CONCAT('Prijava za turnir povučena', IF(myreason <> '', CONCAT(': ', myreason), '.')), 300), _UserID, IFNULL(mybyname, ''));
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF myasboard = 1 AND mysend = 0 THEN
        CALL `TournamentTellFill`(0, _EntryID);
        SET myhr = LEFT(CONCAT('Uprava je povukla prijavu: ', myename, ' (', mytname, '). Razlog: ', myreason), 255);
        SET myen = LEFT(CONCAT('The board withdrew the entry: ', myename, ' (', mytname, '). Reason: ', myreason), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'tournament_entry', _EntryID, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpTournamentTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'entry' AS _set, _EntryID AS `EntryID`, myevent AS `TournamentEventID`, myclub AS `ClubID`, 'withdrawn' AS `Status`, myback AS `FeeBack`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_entry' AND n.`RefID` = _EntryID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
