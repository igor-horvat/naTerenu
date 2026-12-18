USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAccessGet`;
DELIMITER $$
CREATE PROCEDURE `ClubAccessGet`(
    IN  _ClubID      INT UNSIGNED,
    IN  _UserID      INT UNSIGNED,
    OUT _Found       TINYINT UNSIGNED,   -- 1 = the club exists
    OUT _Status      VARCHAR(10),        -- requested | setup | active | paused | closed
    OUT _IsPresident TINYINT UNSIGNED,
    OUT _IsTreasurer TINYINT UNSIGNED,
    OUT _IsSecretary TINYINT UNSIGNED,
    OUT _IsCoach     TINYINT UNSIGNED,   -- an active coach role (its groups: GroupCoaches)
    OUT _IsManager   TINYINT UNSIGNED,   -- an active team-manager role
    OUT _HasRole     TINYINT UNSIGNED    -- any of the five
)
MyProc:BEGIN
    -- "WHO IS ASKING, IN THIS CLUB" -- THE one place the club procs learn the caller's roles
    -- (PLAN §2.1: a role per (user, club), never in the token). Called by every Club* / Invite*
    -- proc with the UserID from the token, never with one from a request body.
    -- Internal: INTO only, selects nothing to the client, so it can be called from any proc.
    --
    -- The rules built on it (each proc applies its own; api/CLAUDE.md "Roles per club"):
    --   read the club          any role
    --   club data, roles       president (everything); the secretary gives coach / team manager
    --   "Klub" mode            any role (ClubSetActive)
    -- A club where the caller has no role reads as "not found" (117001) in every proc. Being a
    -- parent or a member there is NOT a role: that is MemberAccessCheck (task 08).
    SET _Found = 0, _Status = '', _IsPresident = 0, _IsTreasurer = 0, _IsSecretary = 0, _IsCoach = 0, _IsManager = 0, _HasRole = 0;
    SELECT 1, c.`Status` INTO _Found, _Status FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    IF _Found = 0 OR IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT IFNULL(SUM(r.`Role` = 'president'), 0) > 0, IFNULL(SUM(r.`Role` = 'treasurer'), 0) > 0,
           IFNULL(SUM(r.`Role` = 'secretary'), 0) > 0, IFNULL(SUM(r.`Role` = 'coach'), 0) > 0,
           IFNULL(SUM(r.`Role` = 'team_manager'), 0) > 0, COUNT(*) > 0
        INTO _IsPresident, _IsTreasurer, _IsSecretary, _IsCoach, _IsManager, _HasRole
        FROM `ClubRoles` r
        WHERE r.`ClubID` = _ClubID AND r.`UserID` = _UserID AND r.`Active` = 1;
END $$

DELIMITER ;
