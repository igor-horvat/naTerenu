USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InviteGetByToken`;
DELIMITER $$
CREATE PROCEDURE `InviteGetByToken`(
    IN _TokenHash CHAR(64)
)
MyProc:BEGIN
    -- An invitation read by its token, with NO session: the site's /invite/<token> shows it
    -- before anybody signs in (the route is @Public and throttled). One link shape for both
    -- kinds (PLAN §1.5): a CLUB ROLE (Invites), a CLUB'S INVITATION TO CLAIM A MEMBER (MemberInvites,
    -- task 10) or a GUARDIAN LINK / a child's own account (GuardianInvites). Only what the invitee needs: who invites (first name), into what, as
    -- what, and the address it was sent to, which the holder of the mailed token already has.
    -- Children by FIRST NAME only. No ids, never another person's contact.
    -- Codes: 117101 unknown, used, revoked or expired.
    -- Sets: invite { Kind: club_role | member | guardian | own_account, ClubName, ClubCity, Role,
    --       GroupNames, Children, Relation, Level, Email, EmailHasAccount, InviterFirstName,
    --       ExpiresAt, Blocked (1 = the club cannot take it now: closed or paused) }.
    DECLARE myinvite INT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    SELECT i.`InviteID`, i.`ClubID` INTO myinvite, myclub FROM `Invites` i
        WHERE i.`TokenHash` = _TokenHash AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW() LIMIT 1;
    IF IFNULL(myinvite, 0) > 0 THEN
        CALL `ClubWriteCheck`(myclub, mycode);
        SELECT 'invite' AS _set, 'club_role' AS `Kind`, c.`ShortName` AS `ClubName`, c.`City` AS `ClubCity`, i.`Role`,
            (SELECT IFNULL(GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', '), '') FROM `ClubGroups` g
                WHERE i.`GroupIDs` <> '' AND FIND_IN_SET(g.`GroupID`, i.`GroupIDs`) > 0 AND g.`ClubID` = i.`ClubID`) AS `GroupNames`,
            NULL AS `Children`, NULL AS `Relation`, NULL AS `Level`, i.`Email`,
            EXISTS (SELECT 1 FROM `Users` u WHERE u.`Email` = i.`Email` AND u.`DeletedAt` IS NULL) AS `EmailHasAccount`,
            (SELECT u.`Name` FROM `Users` u WHERE u.`UserID` = i.`InvitedByUserID`) AS `InviterFirstName`,
            i.`ExpiresAt`, IF(mycode = 0, 0, 1) AS `Blocked`
            FROM `Invites` i INNER JOIN `Clubs` c ON c.`ClubID` = i.`ClubID`
            WHERE i.`InviteID` = myinvite;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    -- THE CLUB'S INVITATION TO CLAIM A MEMBER (MemberInvites; task 10): Kind 'member'. The member as
    -- 'Luka H.' in Children; Relation = what the club's record says the address is ('self' = the
    -- member's own). Blocked = the club cannot take a claim now (not active).
    SELECT mi.`InviteID`, mi.`ClubID` INTO myinvite, myclub FROM `MemberInvites` mi
        WHERE mi.`TokenHash` = _TokenHash AND mi.`Status` = 'pending' AND mi.`ExpiresAt` > NOW() LIMIT 1;
    IF IFNULL(myinvite, 0) > 0 THEN
        CALL `ClubSendCheck`(myclub, 'parents', mycode);
        SELECT 'invite' AS _set, 'member' AS `Kind`, c.`ShortName` AS `ClubName`, c.`City` AS `ClubCity`, NULL AS `Role`, NULL AS `GroupNames`,
            TRIM(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', LEFT(m.`Surname`, 1), '.')))) AS `Children`, mi.`Relation`, NULL AS `Level`, mi.`Email`,
            EXISTS (SELECT 1 FROM `Users` u WHERE u.`Email` = mi.`Email` AND u.`DeletedAt` IS NULL) AS `EmailHasAccount`,
            (SELECT u.`Name` FROM `Users` u WHERE u.`UserID` = mi.`InvitedByUserID`) AS `InviterFirstName`,
            mi.`ExpiresAt`, IF(mycode = 0, 0, 1) AS `Blocked`
            FROM `MemberInvites` mi INNER JOIN `Clubs` c ON c.`ClubID` = mi.`ClubID` INNER JOIN `ClubMembers` m ON m.`MemberID` = mi.`MemberID`
            WHERE mi.`InviteID` = myinvite;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT gi.`InviteID` INTO myinvite FROM `GuardianInvites` gi
        WHERE gi.`TokenHash` = _TokenHash AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW() LIMIT 1;
    IF IFNULL(myinvite, 0) = 0 THEN
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'invite' AS _set, gi.`Kind`, NULL AS `ClubName`, NULL AS `ClubCity`, NULL AS `Role`, NULL AS `GroupNames`,
        (SELECT GROUP_CONCAT(p.`Name` ORDER BY p.`BirthDate`, p.`PersonID` SEPARATOR ', ')
            FROM `GuardianInviteChildren` gc INNER JOIN `Persons` p ON p.`PersonID` = gc.`ChildPersonID`
            WHERE gc.`InviteID` = gi.`InviteID`) AS `Children`,
        IF(gi.`Kind` = 'guardian', gi.`Relation`, NULL) AS `Relation`, IF(gi.`Kind` = 'guardian', gi.`Level`, NULL) AS `Level`,
        gi.`Email`,
        EXISTS (SELECT 1 FROM `Users` u WHERE u.`Email` = gi.`Email` AND u.`DeletedAt` IS NULL) AS `EmailHasAccount`,
        (SELECT u.`Name` FROM `Users` u WHERE u.`UserID` = gi.`InvitedByUserID`) AS `InviterFirstName`,
        gi.`ExpiresAt`, 0 AS `Blocked`
        FROM `GuardianInvites` gi WHERE gi.`InviteID` = myinvite;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
