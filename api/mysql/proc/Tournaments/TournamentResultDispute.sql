USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentResultDispute`;
DELIMITER $$
CREATE PROCEDURE `TournamentResultDispute`(
    IN _UserID   INT UNSIGNED,
    IN _MatchID  INT UNSIGNED,
    IN _Reason   VARCHAR(300)
)
MyProc:BEGIN
    -- NE SLAŽEM SE (PLAN §4.21 step 5; task 74): the OTHER side's adult (118120) disputes a result waiting for them (118152), with a
    -- reason (3-300; 118121). The result 'disputed': nothing moves, the 48 hours stop; THE BOARD DECIDES -- confirms it
    -- (TournamentResultConfirm: upheld) or enters the right one (TournamentResultEnter: the old one 'replaced'). The club's president(s)
    -- and secretary(ies) get 'tournament_disputed' and a push.
    -- Codes: 117003 | 117004 | 118035-118037 | 118121 | 118147 | 118120 | 118152. The alert goes to the board only (staff: no ClubSendCheck).
    -- Sets: result { ResultID, MatchID, ClubID, Status }, alerts.
    DECLARE myclub, mytournament, myevent, mylock, myresult INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref, mysides, myentered TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrstatus VARCHAR(10) DEFAULT NULL;
    DECLARE myreason VARCHAR(300) DEFAULT TRIM(IFNULL(_Reason, ''));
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
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentResultDispute: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`TournamentID`, m.`TournamentEventID` INTO mytournament, myevent FROM `TournamentMatches` m WHERE m.`MatchID` = IFNULL(_MatchID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    CALL `TournamentSidesOf`(_UserID, _MatchID, mysides);
    IF myclub = 0 OR mysee = 0 OR mysides = 0 THEN
        SELECT 118147 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 118121 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT e.`Name` INTO myename FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent;
    START TRANSACTION;
    SELECT m.`MatchID`, IFNULL(m.`ResultID`, 0) INTO mylock, myresult FROM `TournamentMatches` m WHERE m.`MatchID` = _MatchID AND m.`Status` = 'ready' FOR UPDATE;
    SELECT r.`Status`, r.`EnteredSide`, r.`ScoreText` INTO myrstatus, myentered, mytext FROM `MatchResults` r WHERE r.`ResultID` = myresult FOR UPDATE;
    IF myrstatus IS NULL OR myrstatus <> 'pending' THEN
        ROLLBACK;
        SELECT 118152 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT ((myentered = 1 AND mysides & 2) OR (myentered = 2 AND mysides & 1)) THEN
        ROLLBACK;
        SELECT 118120 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MatchResults` SET `Status` = 'disputed', `DisputedAt` = UTC_TIMESTAMP(), `DisputedByUserID` = _UserID, `DisputedByName` = IFNULL(mybyname, ''),
            `DisputeReason` = myreason
        WHERE `ResultID` = myresult;
    SELECT TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))),
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), '')))
        INTO myname1, myname2
        FROM `TournamentMatches` m
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        WHERE m.`MatchID` = _MatchID;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Osporen rezultat (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '. Odlučuje uprava.'), 255);
    SET myen = LEFT(CONCAT('A disputed result (', myename, '): ', myname1, ' – ', myname2, ' ', mytext, '. The board decides.'), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT u.`UserID`, _UserID, 'tournament_disputed', _MatchID, IF(u.`LangID` = 5, myhr, myen)
        FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('president', 'secretary') AND r.`UserID` <> _UserID;
    COMMIT;
    SELECT 'result' AS _set, myresult AS `ResultID`, _MatchID AS `MatchID`, myclub AS `ClubID`, 'disputed' AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_disputed' AND n.`RefID` = _MatchID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
