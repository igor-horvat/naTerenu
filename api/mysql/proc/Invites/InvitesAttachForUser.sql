USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InvitesAttachForUser`;
DELIMITER $$
CREATE PROCEDURE `InvitesAttachForUser`(
    IN  _UserID INT UNSIGNED,
    OUT _Count  INT UNSIGNED
)
MyProc:BEGIN
    -- What waits for this account's address, now that it is PROVEN (PLAN §3.1, §3.2: "attaches
    -- only on a verified e-mail, never by phone", also when the person signs up without the
    -- link):
    --   * every pending, unexpired CLUB-ROLE invitation ATTACHES (ClubRoleAdd), each with its
    --     alert club_role_added. One whose club is closed or paused stays pending (it expires).
    --   * every pending GUARDIAN invitation becomes an ALERT (guardian_invite): a link to a
    --     child is confirmed by the person, never made unasked (GuardianInviteDecide). The one
    --     whose token the person just used is attached by InviteSignUp itself.
    --
    -- CALL IT ONLY ONCE THE ADDRESS IS PROVEN: from UserVerifyEmailToken (the mailed link was
    -- opened) and InviteSignUp (the invitation token was mailed to it). Never at sign-up, never
    -- on a profile change. The account must be verified (Activity 1) or nothing attaches.
    -- Internal: selects nothing to the client, no transaction of its own. _Count = roles attached.
    DECLARE myemail   VARCHAR(100) DEFAULT NULL;
    DECLARE mydone    INT DEFAULT 0;
    DECLARE myinvite  INT UNSIGNED DEFAULT 0;
    DECLARE myclub    INT UNSIGNED;
    DECLARE myrolename VARCHAR(15);
    DECLARE mygroups  VARCHAR(255);
    DECLARE myby      INT UNSIGNED;
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myroleid  INT UNSIGNED DEFAULT 0;
    DECLARE mynew     TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT i.`InviteID`, i.`ClubID`, i.`Role`, i.`GroupIDs`, IFNULL(i.`InvitedByUserID`, 0)
        FROM `Invites` i
        WHERE i.`Email` = myemail AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW()
        ORDER BY i.`InviteID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Count = 0;
    SELECT LOWER(`Email`) INTO myemail FROM `Users`
        WHERE `UserID` = _UserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myemail IS NULL OR myemail = '' THEN
        LEAVE MyProc;
    END IF;
    SET mydone = 0;
    OPEN mycur;
    readLoop: LOOP
        FETCH mycur INTO myinvite, myclub, myrolename, mygroups, myby;
        IF mydone = 1 THEN
            LEAVE readLoop;
        END IF;
        CALL `ClubWriteCheck`(myclub, mycode);
        IF mycode = 0 THEN
            CALL `ClubRoleAdd`(myclub, _UserID, myrolename, mygroups, myby, myroleid, mynew);
            UPDATE `Invites` SET `Status` = 'accepted', `AcceptedByUserID` = _UserID, `AcceptedAt` = NOW()
                WHERE `InviteID` = myinvite;
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT _UserID, NULLIF(myby, 0), 'club_role_added', myclub, LEFT(c.`ShortName`, 255)
                FROM `Clubs` c WHERE c.`ClubID` = myclub;
            SET _Count = _Count + 1;
        END IF;
        -- A SELECT ... INTO that finds nothing inside a called proc raises NOT FOUND into
        -- this handler; only FETCH may end the loop.
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    -- Guardian invitations: an alert each, once (not for one that already has its alert).
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT _UserID, gi.`InvitedByUserID`, 'guardian_invite', gi.`InviteID`,
               LEFT(IFNULL((SELECT GROUP_CONCAT(TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)) ORDER BY p.`BirthDate`, p.`PersonID` SEPARATOR ', ')
                            FROM `GuardianInviteChildren` gc INNER JOIN `Persons` p ON p.`PersonID` = gc.`ChildPersonID`
                            WHERE gc.`InviteID` = gi.`InviteID`), ''), 255)
        FROM `GuardianInvites` gi
        WHERE gi.`Email` = myemail AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW()
          AND NOT EXISTS (SELECT 1 FROM `Notifications` n
                          WHERE n.`UserID` = _UserID AND n.`Type` = 'guardian_invite' AND n.`RefID` = gi.`InviteID`);
    -- The clubs' invitations to claim a member (task 10): an alert each, once -- the person confirms
    -- (MemberInviteDecide), nothing attaches unasked.
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT _UserID, mi.`InvitedByUserID`, 'member_invite', mi.`InviteID`, LEFT(CONCAT(c.`ShortName`, ': ', TRIM(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', LEFT(m.`Surname`, 1), '.'))))), 255)
        FROM `MemberInvites` mi INNER JOIN `Clubs` c ON c.`ClubID` = mi.`ClubID` INNER JOIN `ClubMembers` m ON m.`MemberID` = mi.`MemberID`
        WHERE mi.`Email` = myemail AND mi.`Status` = 'pending' AND mi.`ExpiresAt` > NOW()
          AND NOT EXISTS (SELECT 1 FROM `Notifications` n
                          WHERE n.`UserID` = _UserID AND n.`Type` = 'member_invite' AND n.`RefID` = mi.`InviteID`);
END $$

DELIMITER ;
