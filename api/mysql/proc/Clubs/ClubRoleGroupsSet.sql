USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRoleGroupsSet`;
DELIMITER $$
CREATE PROCEDURE `ClubRoleGroupsSet`(
    IN _ActorUserID INT UNSIGNED,
    IN _ClubRoleID  INT UNSIGNED,
    IN _GroupIDs    VARCHAR(255)       -- '3,5': the whole new list, at least one
)
MyProc:BEGIN
    -- Which groups a coach's or a team manager's role covers: the president or the secretary
    -- replaces the list. The club comes from the row; every group must be of that club (117007).
    -- Codes: 117012 no such active role in a club of yours | 117002 | 117006 not a coach /
    --        team-manager role | 117007 | 117003 / 117004 | 117010 rolled back | 117895 the person may not work with
    --        children now (a child-work ban, task 21) and a group has minors.
    -- Sets: changed { ClubRoleID, ClubID, UserID, Role, GroupIDs }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT 0;
    DECLARE myrolename VARCHAR(15) DEFAULT '';
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mycount INT DEFAULT 0;
    DECLARE myvalid INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubRoleGroupsSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, r.`UserID`, r.`Role` INTO myclub, mytarget, myrolename FROM `ClubRoles` r
        WHERE r.`ClubRoleID` = _ClubRoleID AND r.`Active` = 1 LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117012 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _ActorUserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117012 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrolename NOT IN ('coach', 'team_manager') THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_GroupIDs, '') NOT REGEXP '^[0-9]+(,[0-9]+){0,39}$' THEN
        SELECT 117007 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(DISTINCT j.`id`), COUNT(DISTINCT g.`GroupID`) INTO mycount, myvalid
        FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = myclub AND g.`Active` = 1;
    IF mycount = 0 OR myvalid <> mycount THEN
        SELECT 117007 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 21: a person under a child-work ban is never put into a group with minors (117895: "ask the president")
    DROP TEMPORARY TABLE IF EXISTS `tmpBanAssign`;
    CREATE TEMPORARY TABLE `tmpBanAssign` (`UserID` INT UNSIGNED NOT NULL, `GroupID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `GroupID`)) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpBanAssign` (`UserID`, `GroupID`)
        SELECT mytarget, j.`id` FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    CALL `ChildWorkBanAssignCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    -- Only the CURRENT season's rows are replaced: an old season keeps who coached it (task 08).
    DELETE gc FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
        WHERE gc.`ClubRoleID` = _ClubRoleID AND s.`IsCurrent` = 1;
    INSERT IGNORE INTO `GroupCoaches` (`ClubRoleID`, `GroupID`)
        SELECT _ClubRoleID, g.`GroupID`
        FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
        INNER JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = myclub;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'changed' AS _set, _ClubRoleID AS `ClubRoleID`, myclub AS `ClubID`, mytarget AS `UserID`, myrolename AS `Role`,
        IFNULL((SELECT GROUP_CONCAT(gc.`GroupID` ORDER BY gc.`GroupID` SEPARATOR ',')
                FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
                WHERE gc.`ClubRoleID` = _ClubRoleID AND s.`IsCurrent` = 1), '') AS `GroupIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
