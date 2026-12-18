USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InviteAccept`;
DELIMITER $$
CREATE PROCEDURE `InviteAccept`(
    IN _UserID        INT UNSIGNED,
    IN _TokenHash     CHAR(64),
    IN _Relation      VARCHAR(20),     -- a claim (Kind member): mother | father | legal_guardian ('' = the club's record)
    IN _MatchPersonID INT UNSIGNED     -- a claim: "it is the same child as mine" (0 = no)
)
MyProc:BEGIN
    -- Accept an invitation SIGNED IN (the link opened in the app or on the site with a
    -- session): a club role (Invites), a guardian link / own account (GuardianInvites), or THE
    -- CLUB'S INVITATION TO CLAIM A MEMBER (MemberInvites, Kind 'member'; task 10: MemberInviteAttach).
    -- ONLY THE ACCOUNT WHOSE VERIFIED E-MAIL IS THE INVITATION'S ADDRESS may take it ("attaches
    -- only on a verified e-mail"; mojaRunda's stricter rule): a forwarded link is useless to
    -- anybody else. Once: the token is spent.
    -- Codes: 117101 unknown, used, revoked or expired | 117104 the account's e-mail is not
    --        verified | 117103 the invitation is for another e-mail address | 117003 / 117004
    --        the club is closed / paused | GuardianInviteAttach's (117303, 117307, 117314,
    --        117315) | 117010 rolled back.
    -- Sets: result { Kind, ClubID, ClubName, Role, Attached }, alerts.
    DECLARE myinvite INT UNSIGNED DEFAULT 0;
    DECLARE myginvite INT UNSIGNED DEFAULT 0;
    DECLARE myminvite, mymember, myperson INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(12) DEFAULT 'club_role';
    DECLARE myinvemail VARCHAR(100) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrolename VARCHAR(15) DEFAULT '';
    DECLARE mygroups VARCHAR(255) DEFAULT '';
    DECLARE myby INT UNSIGNED DEFAULT 0;
    DECLARE myemail VARCHAR(100) DEFAULT NULL;
    DECLARE myactivity TINYINT DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myroleid INT UNSIGNED DEFAULT 0;
    DECLARE mynew TINYINT UNSIGNED DEFAULT 0;
    DECLARE myattached INT UNSIGNED DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('InviteAccept: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT `Email`, `Activity` INTO myemail, myactivity FROM `Users`
        WHERE `UserID` = _UserID AND `DeletedAt` IS NULL LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n WHERE n.`UserID` = _UserID;
    START TRANSACTION;
    SELECT i.`InviteID`, i.`Email`, i.`ClubID`, i.`Role`, i.`GroupIDs`, IFNULL(i.`InvitedByUserID`, 0)
        INTO myinvite, myinvemail, myclub, myrolename, mygroups, myby
        FROM `Invites` i
        WHERE i.`TokenHash` = _TokenHash AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW()
        LIMIT 1 FOR UPDATE;
    IF IFNULL(myinvite, 0) = 0 THEN
        SELECT gi.`InviteID`, gi.`Email`, gi.`Kind` INTO myginvite, myinvemail, mykind
            FROM `GuardianInvites` gi
            WHERE gi.`TokenHash` = _TokenHash AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW()
            LIMIT 1 FOR UPDATE;
        IF IFNULL(myginvite, 0) = 0 THEN
            SELECT mi.`InviteID`, mi.`Email`, mi.`ClubID` INTO myminvite, myinvemail, myclub
                FROM `MemberInvites` mi
                WHERE mi.`TokenHash` = _TokenHash AND mi.`Status` = 'pending' AND mi.`ExpiresAt` > NOW()
                LIMIT 1 FOR UPDATE;
            IF IFNULL(myminvite, 0) = 0 THEN
                ROLLBACK;
                SELECT 117101 AS exit_code; LEAVE MyProc;
            END IF;
            SET mykind = 'member';
        END IF;
    END IF;
    IF myemail IS NULL OR IFNULL(myactivity, 0) <> 1 THEN
        ROLLBACK;
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    IF LOWER(myemail) <> LOWER(myinvemail) THEN
        ROLLBACK;
        SELECT 117103 AS exit_code; LEAVE MyProc;
    END IF;
    IF myinvite > 0 THEN
        CALL `ClubWriteCheck`(myclub, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        CALL `ClubRoleAdd`(myclub, _UserID, myrolename, mygroups, myby, myroleid, mynew);
        UPDATE `Invites` SET `Status` = 'accepted', `AcceptedByUserID` = _UserID, `AcceptedAt` = NOW()
            WHERE `InviteID` = myinvite;
        IF mynew = 1 THEN
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT _UserID, NULLIF(myby, 0), 'club_role_added', myclub, LEFT(c.`ShortName`, 255)
                FROM `Clubs` c WHERE c.`ClubID` = myclub;
        END IF;
        SET myattached = 1;
    ELSEIF myminvite > 0 THEN
        CALL `MemberInviteAttach`(myminvite, _UserID, _Relation, _MatchPersonID, mymember, myperson, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        SET myattached = 1;
    ELSE
        CALL `GuardianInviteAttach`(myginvite, _UserID, myattached, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, mykind AS `Kind`,
        IF(myclub > 0, myclub, NULL) AS `ClubID`,
        (SELECT c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = myclub) AS `ClubName`,
        IF(myinvite > 0, myrolename, NULL) AS `Role`, myattached AS `Attached`, NULLIF(mymember, 0) AS `MemberID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`UserID` = _UserID AND n.`NotificationID` > mylastnotif AND n.`Type` IN ('club_role_added', 'guardian_added');
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
