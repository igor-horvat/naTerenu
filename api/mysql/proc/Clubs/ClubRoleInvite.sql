USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRoleInvite`;
DELIMITER $$
CREATE PROCEDURE `ClubRoleInvite`(
    IN _ActorUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Email       VARCHAR(100),      -- lower-cased and checked by the API
    IN _Name        VARCHAR(100),      -- as the inviter typed it ('' = none)
    IN _Role        VARCHAR(15),       -- president | treasurer | secretary | coach | team_manager
    IN _GroupIDs    VARCHAR(255),      -- '3,5': the groups a coach / team manager covers ('' for the board)
    IN _TokenHash   CHAR(64),          -- SHA-256 of the token the API made (used only for an invite)
    IN _ExpiresDays INT UNSIGNED,
    IN _ViaConsole  TINYINT UNSIGNED   -- 1 = our admin in the console (Users.Role 0), audited by the API
)
MyProc:BEGIN
    -- "Give a role in the club by e-mail" (PLAN §2.1 table, §3.1 steps 3, 5, 6; iZgrada's rules):
    --   * a VERIFIED account with that e-mail -> the role AT ONCE (ClubRoleAdd), alert
    --     club_role_added; the API mails "Dodani ste ...". Nothing to accept.
    --   * no such account (or not verified yet) -> an INVITATION (14 days; a new one revokes the
    --     pending one for the same address and role here) that the API mails as
    --     <web>/invite/<token>; it attaches when that address is verified (InvitesAttachForUser).
    --     Never by phone.
    -- WHO MAY GIVE WHICH ROLE (PLAN §2.1):
    --   president                 our admin at onboarding (_ViaConsole = 1), then another president
    --   treasurer, secretary      the president
    --   coach, team_manager       the president or the secretary, PER GROUP: at least one group,
    --                             every one of THIS club (117007)
    -- Then the status guard (ClubWriteCheck) and "may this club send?" for 'staff'
    -- (ClubSendCheck: yes in setup and active).
    -- Codes: 117001 not found / no role | 117002 not allowed (that role) | 117003 | 117004 |
    --        117006 unknown role | 117007 groups | 117009 the club may not send |
    --        117104 no e-mail | 115203 _ViaConsole and not our admin | 117010 rolled back.
    -- Sets: result { Result: added | invited, AlreadyHad, ClubID, ClubName, Role, GroupIDs,
    --        UserID, Email, Name, LangID, InviteID, ExpiresAt, InviterName }, alerts (0..1).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myallowed TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myemail VARCHAR(100) DEFAULT NULL;
    DECLARE mygroups VARCHAR(255) DEFAULT '';
    DECLARE mycount INT DEFAULT 0;
    DECLARE myvalid INT DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT 0;
    DECLARE myroleid INT UNSIGNED DEFAULT 0;
    DECLARE mynew TINYINT UNSIGNED DEFAULT 0;
    DECLARE myinvite INT UNSIGNED DEFAULT 0;
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubRoleInvite: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myemail = NULLIF(LOWER(TRIM(IFNULL(_Email, ''))), '');
    IF myemail IS NULL THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Role, '') NOT IN ('president', 'treasurer', 'secretary', 'coach', 'team_manager') THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(_ClubID, _ActorUserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ViaConsole, 0) = 1 THEN
        SELECT `Role` INTO mysysrole FROM `Users`
            WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
        IF mysysrole IS NULL OR mysysrole <> 0 THEN
            SELECT 115203 AS exit_code; LEAVE MyProc;
        END IF;
        SET myallowed = 1;
    ELSE
        IF myrole = 0 THEN
            SELECT 117001 AS exit_code; LEAVE MyProc;
        END IF;
        SET myallowed = CASE
            WHEN mypres = 1 THEN 1
            WHEN mysec = 1 AND _Role IN ('coach', 'team_manager') THEN 1
            ELSE 0 END;
    END IF;
    IF myallowed = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'staff', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Role IN ('coach', 'team_manager') THEN
        IF IFNULL(_GroupIDs, '') NOT REGEXP '^[0-9]+(,[0-9]+){0,39}$' THEN
            SELECT 117007 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(DISTINCT j.`id`), COUNT(DISTINCT g.`GroupID`),
               IFNULL(GROUP_CONCAT(DISTINCT g.`GroupID` ORDER BY g.`GroupID` SEPARATOR ','), '')
            INTO mycount, myvalid, mygroups
            FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = _ClubID AND g.`Active` = 1;
        IF mycount = 0 OR myvalid <> mycount THEN
            SELECT 117007 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    -- Only a VERIFIED account (Activity 1) is matched: an unverified one could be anybody's
    -- typo or anybody's attempt -- it gets the invitation, which attaches the moment the
    -- address is verified.
    SELECT `UserID` INTO mytarget FROM `Users`
        WHERE `Email` = myemail AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    SET mytarget = IFNULL(mytarget, 0);
    START TRANSACTION;
    -- An older invitation to the same address and role here is replaced, or is now moot.
    UPDATE `Invites` SET `Status` = 'revoked'
        WHERE `ClubID` = _ClubID AND `Email` = myemail AND `Role` = _Role AND `Status` = 'pending';
    IF mytarget > 0 THEN
        CALL `ClubRoleAdd`(_ClubID, mytarget, _Role, mygroups, _ActorUserID, myroleid, mynew);
        IF mynew = 1 THEN
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT mytarget, _ActorUserID, 'club_role_added', _ClubID, LEFT(c.`ShortName`, 255)
                FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
            SET mynotif = LAST_INSERT_ID();
        END IF;
    ELSE
        INSERT INTO `Invites` (`ClubID`, `Email`, `Name`, `Role`, `GroupIDs`, `TokenHash`, `InvitedByUserID`, `ExpiresAt`)
            VALUES (_ClubID, myemail, LEFT(TRIM(IFNULL(_Name, '')), 100), _Role, mygroups, _TokenHash, _ActorUserID,
                    NOW() + INTERVAL LEAST(GREATEST(IFNULL(_ExpiresDays, 14), 1), 60) DAY);
        SET myinvite = LAST_INSERT_ID();
    END IF;
    COMMIT;
    SELECT 'result' AS _set,
        IF(mytarget > 0, 'added', 'invited') AS `Result`,
        IF(mytarget > 0 AND mynew = 0, 1, 0) AS `AlreadyHad`,
        c.`ClubID`, c.`ShortName` AS `ClubName`, _Role AS `Role`, mygroups AS `GroupIDs`,
        (SELECT IFNULL(GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', '), '') FROM `ClubGroups` g
            WHERE mygroups <> '' AND FIND_IN_SET(g.`GroupID`, mygroups) > 0) AS `GroupNames`,
        IF(mytarget > 0, mytarget, NULL) AS `UserID`,
        myemail AS `Email`,
        IF(mytarget > 0, (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = mytarget),
           LEFT(TRIM(IFNULL(_Name, '')), 100)) AS `Name`,
        IF(mytarget > 0, (SELECT u.`LangID` FROM `Users` u WHERE u.`UserID` = mytarget), 5) AS `LangID`,
        IF(myinvite > 0, myinvite, NULL) AS `InviteID`,
        (SELECT i.`ExpiresAt` FROM `Invites` i WHERE i.`InviteID` = myinvite) AS `ExpiresAt`,
        (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = _ActorUserID) AS `InviterName`
    FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
