USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentPartnerAnswer`;
DELIMITER $$
CREATE PROCEDURE `TournamentPartnerAnswer`(
    IN _UserID   INT UNSIGNED,
    IN _EntryID  INT UNSIGNED,
    IN _Accept   TINYINT UNSIGNED     -- 1 Igram u paru | 0 Ne mogu
)
MyProc:BEGIN
    -- THE DOUBLES PARTNER ANSWERS (PLAN §4.21 step 2; task 74): the partner's own account or a FULL guardian (118138 for anybody else,
    -- a 403), an entry waiting for the partner (118139), the event not drawn yet (118132). YES: the entry 'entered' and the entry fee on
    -- each member player's account (TournamentChargeMake); NO: 'declined' (no fee). The player's adults are told ('tournament_entry').
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118132 | 118138 | 118139.
    -- Sets: entry { EntryID, TournamentEventID, ClubID, Status, ChargeID, PartnerChargeID, Slips }, alerts.
    DECLARE myclub, mytournament, myevent, mymemberclub, mylock, mycharge, mypcharge, myslips, myslips2 INT UNSIGNED DEFAULT 0;
    DECLARE mymember, mypartner INT UNSIGNED DEFAULT NULL;
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myentrystatus, myestatus VARCHAR(10) DEFAULT '';
    DECLARE myfee INT UNSIGNED DEFAULT 0;
    DECLARE mynew VARCHAR(10) DEFAULT '';
    DECLARE mypname VARCHAR(101) DEFAULT '';
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mytname VARCHAR(80) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentPartnerAnswer: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT en.`TournamentID`, en.`TournamentEventID`, en.`MemberID`, en.`PartnerMemberID` INTO mytournament, myevent, mymember, mypartner
        FROM `TournamentEntries` en WHERE en.`EntryID` = IFNULL(_EntryID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mysee = 0 OR mypartner IS NULL THEN
        SELECT 118138 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberAccessCheck`(_UserID, mypartner, mylevel, mymemberclub);
    IF mylevel NOT IN ('own', 'full') OR mymemberclub <> myclub THEN
        SELECT 118138 AS exit_code; LEAVE MyProc;
    END IF;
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
    SELECT e.`Name`, e.`FeeCents` INTO myename, myfee FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    SELECT t.`Name` INTO mytname FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT e.`TournamentEventID`, e.`Status` INTO mylock, myestatus FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent FOR UPDATE;
    SELECT en.`Status`, en.`FeeCents`, en.`PartnerName` INTO myentrystatus, myfee, mypname FROM `TournamentEntries` en WHERE en.`EntryID` = _EntryID FOR UPDATE;
    IF myentrystatus <> 'partner' THEN
        ROLLBACK;
        SELECT 118139 AS exit_code; LEAVE MyProc;
    END IF;
    IF myestatus NOT IN ('open', 'closed') THEN
        ROLLBACK;
        SELECT 118132 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynew = IF(IFNULL(_Accept, 0) = 1, 'entered', 'declined');
    UPDATE `TournamentEntries` SET `Status` = mynew, `PartnerAnsweredAt` = UTC_TIMESTAMP(), `PartnerAnsweredByUserID` = _UserID,
            `PartnerAnsweredByName` = IFNULL(mybyname, '')
        WHERE `EntryID` = _EntryID;
    IF mynew = 'entered' AND myfee > 0 THEN
        SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = LEAST(IFNULL(mymember, 4294967295), mypartner) FOR UPDATE;
        SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = GREATEST(IFNULL(mymember, 0), mypartner) FOR UPDATE;
        IF mymember IS NOT NULL THEN
            CALL `TournamentChargeMake`(mymember, LEFT(CONCAT('Kotizacija: ', mytname, ' – ', myename), 80), myfee, _UserID, IFNULL(mybyname, ''), mycharge, myslips);
        END IF;
        CALL `TournamentChargeMake`(mypartner, LEFT(CONCAT('Kotizacija: ', mytname, ' – ', myename), 80), myfee, _UserID, IFNULL(mybyname, ''), mypcharge, myslips2);
        UPDATE `TournamentEntries` SET `ChargeID` = NULLIF(mycharge, 0), `PartnerChargeID` = NULLIF(mypcharge, 0) WHERE `EntryID` = _EntryID;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    CALL `TournamentTellFill`(0, _EntryID);
    IF mynew = 'entered' THEN
        SET myhr = LEFT(CONCAT(mypname, ' igra u paru s vama: ', myename, ' (', mytname, '). Prijava je upisana.'), 255);
        SET myen = LEFT(CONCAT(mypname, ' will play doubles with you: ', myename, ' (', mytname, '). The entry is in.'), 255);
    ELSE
        SET myhr = LEFT(CONCAT(mypname, ' ne može igrati u paru: ', myename, ' (', mytname, '). Prijava nije upisana.'), 255);
        SET myen = LEFT(CONCAT(mypname, ' cannot play doubles: ', myename, ' (', mytname, '). The entry is not in.'), 255);
    END IF;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT t.`UserID`, _UserID, 'tournament_entry', _EntryID, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpTournamentTell` t WHERE t.`Side` = 1 AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'entry' AS _set, _EntryID AS `EntryID`, myevent AS `TournamentEventID`, myclub AS `ClubID`, mynew AS `Status`,
           NULLIF(mycharge, 0) AS `ChargeID`, NULLIF(mypcharge, 0) AS `PartnerChargeID`, myslips + myslips2 AS `Slips`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_entry' AND n.`RefID` = _EntryID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
