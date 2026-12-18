USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InviteRevoke`;
DELIMITER $$
CREATE PROCEDURE `InviteRevoke`(
    IN _ActorUserID INT UNSIGNED,
    IN _InviteID    INT UNSIGNED,
    IN _ViaConsole  TINYINT UNSIGNED   -- 1 = our admin in the console, audited by the API
)
MyProc:BEGIN
    -- Take a pending CLUB-ROLE invitation back (a guardian's: GuardianInviteRevoke). The club
    -- comes from the row. Who: whoever sent it; the president (any); the secretary (a coach's
    -- or a team manager's); our admin from the console.
    -- Codes: 117101 no such pending invitation (or not in a club of yours) | 117106 not
    --        allowed | 115203.
    -- Sets: revoked { InviteID, ClubID }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrolename VARCHAR(15) DEFAULT '';
    DECLARE myby INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT i.`ClubID`, i.`Role`, IFNULL(i.`InvitedByUserID`, 0) INTO myclub, myrolename, myby FROM `Invites` i
        WHERE i.`InviteID` = _InviteID AND i.`Status` = 'pending' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ViaConsole, 0) = 1 THEN
        SELECT `Role` INTO mysysrole FROM `Users`
            WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
        IF mysysrole IS NULL OR mysysrole <> 0 THEN
            SELECT 115203 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        CALL `ClubAccessGet`(myclub, _ActorUserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
        IF myrole = 0 THEN
            SELECT 117101 AS exit_code; LEAVE MyProc;
        END IF;
        IF NOT (myby = _ActorUserID OR mypres = 1 OR (mysec = 1 AND myrolename IN ('coach', 'team_manager'))) THEN
            SELECT 117106 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `Invites` SET `Status` = 'revoked' WHERE `InviteID` = _InviteID AND `Status` = 'pending';
    SELECT 'revoked' AS _set, _InviteID AS `InviteID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
