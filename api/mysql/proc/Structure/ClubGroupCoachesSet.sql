USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGroupCoachesSet`;
DELIMITER $$
CREATE PROCEDURE `ClubGroupCoachesSet`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,
    IN _Coaches JSON                  -- [{ ClubRoleID, Kind: main | assistant }]: the whole new list; [] = nobody
)
MyProc:BEGIN
    -- A GROUP'S COACHES, MAIN AND ASSISTANT (PLAN §4.1 step 1, §6 `GroupCoach`): THE PRESIDENT OR
    -- THE SECRETARY. The list names CLUB ROLES that already exist -- an active coach's or team
    -- manager's role OF THE GROUP'S CLUB (a new coach is invited on "Uloge": ClubRoleInvite); the
    -- club comes from the group's row. A team manager's row is always 'main' (GroupCoaches). This
    -- is the same table a role's groups are kept in (ClubRoleGroupsSet), seen from the group.
    -- Codes: 117019 no such group of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117514 a role that is not an active coach / team-manager role of this club, or a bad kind
    --        | 117895 a person under a child-work ban (task 21) and the group has minors.
    -- Sets: group { GroupID, ClubID }, affected { UserID } (whose "Klub" mode must re-read its groups).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycount, myvalid INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubGroupCoachesSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT g.`ClubID` INTO myclub FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Coaches IS NULL OR JSON_TYPE(_Coaches) <> 'ARRAY' OR JSON_LENGTH(_Coaches) > 20 THEN
        SELECT 117514 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*), COUNT(r.`ClubRoleID`) INTO mycount, myvalid
        FROM JSON_TABLE(_Coaches, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$.ClubRoleID', `Kind` VARCHAR(12) PATH '$.Kind' DEFAULT '"main"' ON EMPTY)) j
        LEFT JOIN `ClubRoles` r ON r.`ClubRoleID` = j.`id` AND r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
            AND IFNULL(j.`Kind`, '') IN ('main', 'assistant');
    IF myvalid <> mycount THEN
        SELECT 117514 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 21: a person under a child-work ban is never put into a group with minors (117895: "ask the president")
    DROP TEMPORARY TABLE IF EXISTS `tmpBanAssign`;
    CREATE TEMPORARY TABLE `tmpBanAssign` (`UserID` INT UNSIGNED NOT NULL, `GroupID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `GroupID`)) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpBanAssign` (`UserID`, `GroupID`)
        SELECT r.`UserID`, _GroupID
        FROM JSON_TABLE(_Coaches, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$.ClubRoleID')) j
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = j.`id` AND r.`ClubID` = myclub;
    CALL `ChildWorkBanAssignCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmp_coach_users;
    CREATE TEMPORARY TABLE tmp_coach_users (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO tmp_coach_users (`UserID`)
        SELECT r.`UserID` FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` WHERE gc.`GroupID` = _GroupID;
    START TRANSACTION;
    DELETE FROM `GroupCoaches` WHERE `GroupID` = _GroupID;
    INSERT IGNORE INTO `GroupCoaches` (`ClubRoleID`, `GroupID`, `Kind`)
        SELECT r.`ClubRoleID`, _GroupID, IF(r.`Role` = 'team_manager', 'main', j.`Kind`)
        FROM JSON_TABLE(_Coaches, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$.ClubRoleID', `Kind` VARCHAR(12) PATH '$.Kind' DEFAULT '"main"' ON EMPTY)) j
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = j.`id` AND r.`ClubID` = myclub;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    INSERT IGNORE INTO tmp_coach_users (`UserID`)
        SELECT r.`UserID` FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` WHERE gc.`GroupID` = _GroupID;
    SELECT 'group' AS _set, _GroupID AS `GroupID`, myclub AS `ClubID`;
    SELECT 'affected' AS _set, t.`UserID` FROM tmp_coach_users t;
    DROP TEMPORARY TABLE IF EXISTS tmp_coach_users;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
