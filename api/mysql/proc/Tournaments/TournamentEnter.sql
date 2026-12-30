USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEnter`;
DELIMITER $$
CREATE PROCEDURE `TournamentEnter`(
    IN _UserID           INT UNSIGNED,
    IN _EventID          INT UNSIGNED,
    IN _MemberID         INT UNSIGNED,    -- the player: my own record, my child's as a FULL guardian -- or, for the board, any current member (0 with a guest)
    IN _PartnerMemberID  INT UNSIGNED,    -- doubles: the partner, a member (0 = a guest or none)
    IN _GuestName        VARCHAR(101),    -- the board only: a guest player by name
    IN _PartnerGuestName VARCHAR(101)     -- the board only: a guest partner by name
)
MyProc:BEGIN
    -- ENTERING AN EVENT (PLAN §4.21 step 2; task 74): "Moje" › Turniri › Prijavi se, and the board's "Dodaj prijavu". WHO: the member
    -- themselves or a FULL guardian for their child (never a helper, never another family: 118134, a 403); the president or the
    -- secretary any current member, and a GUEST BY NAME (no contact, no account). WHEN: the club active (ClubWriteCheck, ClubSendCheck
    -- 'parents'), the feature on; a member while the tournament is published, the event 'open' and the deadline not passed; the board
    -- also once the entries are closed, until the draw (118132). WHO MAY PLAY (TournamentEligibleFill, 118135): a current member, in
    -- one of the chosen groups, born within the age limit. Singles has no partner, doubles one (118137); nobody twice in an event
    -- (118136); not over the largest field (118133, counted under the event's row lock). A MEMBER PICKS A PARTNER as a booking's other
    -- player (BookingPlayersFind): their own family's, or -- while the club lets members see the members' list -- an adult (118134).
    -- THE PARTNER CONFIRMS ('partner', and 'tournament_partner' to the partner's adults) unless the board entered the pair, the partner
    -- is a guest, or the one entering acts for the partner too. Once 'entered', THE ENTRY FEE goes on each member player's account
    -- (TournamentChargeMake, income type event_fee) with its slip.
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118130 | 118132 | 118133 | 118134 | 118135 | 118136 | 118137.
    -- Sets: entry { EntryID, TournamentEventID, ClubID, Status, ChargeID, PartnerChargeID, Slips }, alerts.
    DECLARE myclub, mytournament, mymemberclub, mylock, myentry, mycharge, mypcharge, myslips, myslips2 INT UNSIGNED DEFAULT 0;
    DECLARE mymember INT UNSIGNED DEFAULT NULLIF(IFNULL(_MemberID, 0), 0);
    DECLARE mypartner INT UNSIGNED DEFAULT NULLIF(IFNULL(_PartnerMemberID, 0), 0);
    DECLARE myguest VARCHAR(101) DEFAULT LEFT(TRIM(IFNULL(_GuestName, '')), 101);
    DECLARE mypguest VARCHAR(101) DEFAULT LEFT(TRIM(IFNULL(_PartnerGuestName, '')), 101);
    DECLARE mysee, mystaff, myboard, myref, myasboard, mymine, mypmine, mypadult, myseelist TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mytstatus, myestatus VARCHAR(10) DEFAULT '';
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mydeadline DATE DEFAULT NULL;
    DECLARE mymax, mycount INT DEFAULT 0;
    DECLARE myfee INT UNSIGNED DEFAULT 0;
    DECLARE myname, mypname VARCHAR(101) DEFAULT '';
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mytname VARCHAR(80) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mynew VARCHAR(10) DEFAULT 'entered';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentEnter: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`TournamentID` INTO mytournament FROM `TournamentEvents` e WHERE e.`TournamentEventID` = IFNULL(_EventID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118130 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymember IS NOT NULL THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
        SET mymine = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
    END IF;
    IF mypartner IS NOT NULL THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, mypartner, mylevel, mymemberclub);
        SET mypmine = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
    END IF;
    -- the president and the secretary enter as the board (any member, a guest, a pair at once, also once the entries are closed)
    SET myasboard = myboard;
    IF myasboard = 0 AND (mymine = 0 OR myguest <> '' OR mypguest <> '') THEN
        SELECT 118134 AS exit_code; LEAVE MyProc;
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
    SELECT e.`Kind`, e.`EntryDeadline`, e.`FeeCents`, e.`Name` INTO mykind, mydeadline, myfee, myename
        FROM `TournamentEvents` e WHERE e.`TournamentEventID` = _EventID;
    SELECT t.`Name` INTO mytname FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    -- who plays: a member or (the board) a guest; doubles one partner, singles none
    IF (mymember IS NULL AND CHAR_LENGTH(myguest) < 2) OR (mymember IS NOT NULL AND myguest <> '')
       OR (mykind = 'singles' AND (mypartner IS NOT NULL OR mypguest <> ''))
       OR (mykind = 'doubles' AND ((mypartner IS NULL AND CHAR_LENGTH(mypguest) < 2) OR (mypartner IS NOT NULL AND mypguest <> '')))
       OR (mypartner IS NOT NULL AND mypartner = mymember) THEN
        SELECT 118137 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TournamentEligibleFill`(_EventID);
    -- one read of the temporary table per statement (MySQL cannot open it twice in one)
    IF mymember IS NOT NULL THEN
        SET myname = NULL;
        SELECT t.`Name` INTO myname FROM `tmpTournamentEligible` t WHERE t.`MemberID` = mymember;
        IF myname IS NULL THEN
            SELECT 118135 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET myname = myguest;
    END IF;
    IF mypartner IS NOT NULL THEN
        SET mypname = NULL;
        SELECT t.`Name`, t.`Adult` INTO mypname, mypadult FROM `tmpTournamentEligible` t WHERE t.`MemberID` = mypartner;
        IF mypname IS NULL THEN
            SELECT 118135 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET mypname = mypguest;
    END IF;
    -- a member's partner: their own family's, or an adult while the members' list is open to members
    IF myasboard = 0 AND mypartner IS NOT NULL AND mypmine = 0 THEN
        SELECT c.`MembersSeeList` INTO myseelist FROM `Clubs` c WHERE c.`ClubID` = myclub;
        IF myseelist = 0 OR mypadult = 0 THEN
            SELECT 118134 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT e.`TournamentEventID`, e.`Status`, e.`MaxEntries` INTO mylock, myestatus, mymax FROM `TournamentEvents` e WHERE e.`TournamentEventID` = _EventID FOR UPDATE;
    SELECT t.`Status` INTO mytstatus FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    IF (myasboard = 0 AND (mytstatus <> 'published' OR myestatus <> 'open' OR mytoday > mydeadline))
       OR (myasboard = 1 AND (mytstatus NOT IN ('draft', 'published') OR myestatus NOT IN ('open', 'closed'))) THEN
        ROLLBACK;
        SELECT 118132 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `TournamentEntries` en WHERE en.`TournamentEventID` = _EventID AND en.`Status` IN ('partner', 'entered')
                 AND ((mymember IS NOT NULL AND (en.`MemberID` = mymember OR en.`PartnerMemberID` = mymember))
                      OR (mypartner IS NOT NULL AND (en.`MemberID` = mypartner OR en.`PartnerMemberID` = mypartner)))) THEN
        ROLLBACK;
        SELECT 118136 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mycount FROM `TournamentEntries` en WHERE en.`TournamentEventID` = _EventID AND en.`Status` IN ('partner', 'entered');
    IF mycount >= mymax THEN
        ROLLBACK;
        SELECT 118133 AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind = 'doubles' AND myasboard = 0 AND mypartner IS NOT NULL AND mypmine = 0 THEN
        SET mynew = 'partner';
    END IF;
    INSERT INTO `TournamentEntries` (`TournamentEventID`, `TournamentID`, `ClubID`, `MemberID`, `Name`, `Guest`, `PartnerMemberID`, `PartnerName`,
            `PartnerGuest`, `Status`, `FeeCents`, `Source`, `EnteredByUserID`, `EnteredByName`)
        VALUES (_EventID, mytournament, myclub, mymember, myname, IF(mymember IS NULL, 1, 0), mypartner, IFNULL(mypname, ''),
            IF(mykind = 'doubles' AND mypartner IS NULL, 1, 0), mynew, myfee, IF(myasboard = 1, 'board', 'member'), _UserID, IFNULL(mybyname, ''));
    SET myentry = LAST_INSERT_ID();
    IF mynew = 'entered' AND myfee > 0 THEN
        SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = LEAST(IFNULL(mymember, 4294967295), IFNULL(mypartner, 4294967295)) FOR UPDATE;
        SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = GREATEST(IFNULL(mymember, 0), IFNULL(mypartner, 0)) FOR UPDATE;
        IF mymember IS NOT NULL THEN
            CALL `TournamentChargeMake`(mymember, LEFT(CONCAT('Kotizacija: ', mytname, ' – ', myename), 80), myfee, _UserID, IFNULL(mybyname, ''), mycharge, myslips);
        END IF;
        IF mypartner IS NOT NULL THEN
            CALL `TournamentChargeMake`(mypartner, LEFT(CONCAT('Kotizacija: ', mytname, ' – ', myename), 80), myfee, _UserID, IFNULL(mybyname, ''), mypcharge, myslips2);
        END IF;
        UPDATE `TournamentEntries` SET `ChargeID` = NULLIF(mycharge, 0), `PartnerChargeID` = NULLIF(mypcharge, 0) WHERE `EntryID` = myentry;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    CALL `TournamentTellFill`(0, myentry);
    IF mynew = 'partner' THEN
        SET myhr = LEFT(CONCAT(myname, ' vas zove u par: ', myename, ' (', mytname, '). Potvrdite ili odbijte u Turnirima.'), 255);
        SET myen = LEFT(CONCAT(myname, ' asks you to play doubles: ', myename, ' (', mytname, '). Confirm or decline in Tournaments.'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'tournament_partner', myentry, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpTournamentTell` t WHERE t.`Side` = 2 AND t.`UserID` <> _UserID;
    ELSEIF myasboard = 1 THEN
        SET myhr = LEFT(CONCAT('Uprava vas je prijavila: ', myename, ' (', mytname, ').', IF(myfee > 0, ' Kotizacija je na vašem računu u klubu.', '')), 255);
        SET myen = LEFT(CONCAT('The board entered you: ', myename, ' (', mytname, ').', IF(myfee > 0, ' The entry fee is on your club account.', '')), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'tournament_entry', myentry, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpTournamentTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'entry' AS _set, myentry AS `EntryID`, _EventID AS `TournamentEventID`, myclub AS `ClubID`, mynew AS `Status`,
           NULLIF(mycharge, 0) AS `ChargeID`, NULLIF(mypcharge, 0) AS `PartnerChargeID`, myslips + myslips2 AS `Slips`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` IN ('tournament_partner', 'tournament_entry') AND n.`RefID` = myentry;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
