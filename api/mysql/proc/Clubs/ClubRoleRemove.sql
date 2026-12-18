USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRoleRemove`;
DELIMITER $$
CREATE PROCEDURE `ClubRoleRemove`(
    IN _ActorUserID INT UNSIGNED,
    IN _ClubRoleID  INT UNSIGNED,
    IN _ViaConsole  TINYINT UNSIGNED,  -- 1 = our admin in the console, audited by the API
    IN _StepUp      TINYINT UNSIGNED   -- 1 = the API checked the caller's password for this request (the step-up)
)
MyProc:BEGIN
    -- Take a club role away. The club comes FROM THE ROW, never from the request.
    --   the president     any role -- but THE LAST PRESIDENT CANNOT GO (117015): a club always
    --                     has its zastupnik; give the role to the next one first
    --   the secretary     a coach's or a team manager's
    --   anybody           their own role (the last president excepted)
    --   our admin         any (_ViaConsole = 1), the last president included only when the club
    --                     is closed
    -- The row stays (Active 0, ToDate): who held the role, from when to when. The person's
    -- active club is cleared when no role is left there.
    -- TAKING A PRESIDENT'S ROLE AWAY CHANGES THE PRESIDENT (PLAN §2.5): it needs the password
    -- step-up. Only this proc knows the row is a president's, so the API passes whether the
    -- step-up was done (_StepUp) and the proc answers 46901 when it was not -- after every
    -- access check, so a stranger never learns what the row is.
    -- Codes: 117012 no such active role (or not in a club of yours) | 117002 | 117015 | 46901 |
    --        117003 / 117004 (ClubWriteCheck) | 115203 | 117010 rolled back.
    -- Sets: removed { ClubRoleID, ClubID, UserID, Role, StillInClub }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT 0;
    DECLARE myrolename VARCHAR(15) DEFAULT '';
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystill TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubRoleRemove: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, r.`UserID`, r.`Role` INTO myclub, mytarget, myrolename FROM `ClubRoles` r
        WHERE r.`ClubRoleID` = _ClubRoleID AND r.`Active` = 1 LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117012 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _ActorUserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(_ViaConsole, 0) = 1 THEN
        SELECT `Role` INTO mysysrole FROM `Users`
            WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
        IF mysysrole IS NULL OR mysysrole <> 0 THEN
            SELECT 115203 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        IF myrole = 0 THEN
            SELECT 117012 AS exit_code; LEAVE MyProc;
        END IF;
        IF NOT (mytarget = _ActorUserID OR mypres = 1 OR (mysec = 1 AND myrolename IN ('coach', 'team_manager'))) THEN
            SELECT 117002 AS exit_code; LEAVE MyProc;
        END IF;
        CALL `ClubWriteCheck`(myclub, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF myrolename = 'president' AND mystatus <> 'closed'
       AND (SELECT COUNT(*) FROM `ClubRoles` r WHERE r.`ClubID` = myclub AND r.`Role` = 'president' AND r.`Active` = 1) <= 1 THEN
        SELECT 117015 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrolename = 'president' AND IFNULL(_StepUp, 0) <> 1 THEN
        SELECT 46901 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `ClubRoles` SET `Active` = 0, `ToDate` = CURDATE() WHERE `ClubRoleID` = _ClubRoleID;
    DELETE FROM `GroupCoaches` WHERE `ClubRoleID` = _ClubRoleID;
    SELECT IF(COUNT(*) > 0, 1, 0) INTO mystill FROM `ClubRoles` r
        WHERE r.`ClubID` = myclub AND r.`UserID` = mytarget AND r.`Active` = 1;
    IF mystill = 0 THEN
        UPDATE `UserSettings` SET `ActiveClubID` = NULL WHERE `UserID` = mytarget AND `ActiveClubID` = myclub;
    END IF;
    -- task 25: a president who goes from an active club is a change the registers must be told of (Registar udruga, RNO)
    IF myrolename = 'president' THEN
        CALL `ClubRegisterChangeNote`(myclub, 'president',
            IFNULL((SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = mytarget), ''), '', _ActorUserID);
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'removed' AS _set, _ClubRoleID AS `ClubRoleID`, myclub AS `ClubID`, mytarget AS `UserID`,
        myrolename AS `Role`, mystill AS `StillInClub`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
