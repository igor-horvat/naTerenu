USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRoleAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubRoleAdd`(
    IN  _ClubID     INT UNSIGNED,
    IN  _UserID     INT UNSIGNED,
    IN  _Role       VARCHAR(15),
    IN  _GroupIDs   VARCHAR(255),      -- '3,5' for coach / team_manager; ignored for the board
    IN  _ByUserID   INT UNSIGNED,
    OUT _ClubRoleID INT UNSIGNED,
    OUT _New        TINYINT UNSIGNED   -- 1 = the role was not active before
)
MyProc:BEGIN
    -- THE ONE PLACE A CLUB ROLE IS GIVEN (ClubRoleInvite for an existing account, InviteAccept,
    -- InvitesAttachForUser): one row per (club, user, role), re-opened when it had ended. For a
    -- coach or a team manager the named groups are ADDED to the role's groups (GroupCoaches) --
    -- only groups of THIS club; an id of another club's group is skipped, never trusted.
    -- WHO MAY is the caller's business. Internal: no transaction of its own, selects nothing.
    DECLARE myactive TINYINT UNSIGNED DEFAULT NULL;
    SET _ClubRoleID = 0, _New = 0;
    SELECT r.`ClubRoleID`, r.`Active` INTO _ClubRoleID, myactive FROM `ClubRoles` r
        WHERE r.`ClubID` = _ClubID AND r.`UserID` = _UserID AND r.`Role` = _Role LIMIT 1 FOR UPDATE;
    IF IFNULL(_ClubRoleID, 0) = 0 THEN
        INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `Active`, `FromDate`, `GivenByUserID`)
            VALUES (_ClubID, _UserID, _Role, 1, CURDATE(), NULLIF(_ByUserID, 0));
        SET _ClubRoleID = LAST_INSERT_ID(), _New = 1;
    ELSEIF myactive = 0 THEN
        UPDATE `ClubRoles` SET `Active` = 1, `FromDate` = CURDATE(), `ToDate` = NULL, `GivenByUserID` = NULLIF(_ByUserID, 0)
            WHERE `ClubRoleID` = _ClubRoleID;
        DELETE FROM `GroupCoaches` WHERE `ClubRoleID` = _ClubRoleID;
        SET _New = 1;
    END IF;
    IF _Role IN ('coach', 'team_manager') AND IFNULL(_GroupIDs, '') REGEXP '^[0-9]+(,[0-9]+)*$' THEN
        INSERT IGNORE INTO `GroupCoaches` (`ClubRoleID`, `GroupID`)
            SELECT _ClubRoleID, g.`GroupID`
            FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            INNER JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = _ClubID;
    END IF;
    -- task 25: a NEW president of an active club is a change the registers must be told of (Registar udruga, RNO)
    IF _Role = 'president' AND _New = 1 THEN
        CALL `ClubRegisterChangeNote`(_ClubID, 'president', '',
            IFNULL((SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = _UserID), ''), _ByUserID);
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(_ClubID);
END $$

DELIMITER ;
