USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChecklistGet`;
DELIMITER $$
CREATE PROCEDURE `ClubChecklistGet`(
    IN _UserID     INT UNSIGNED,
    IN _ClubID     INT UNSIGNED,
    IN _ViaConsole TINYINT UNSIGNED    -- 1 = our admin from the console (Users.Role = 0)
)
MyProc:BEGIN
    -- The onboarding checklist of one club (PLAN §3.1), for ITS BOARD (president, treasurer,
    -- secretary) and for OUR ADMIN. ClubChecklistState works it out from the club's data.
    -- State: done | todo (it can be done now) | later (its screens come with task `Task`).
    -- Codes: 117001 no such club / no role there | 117002 not the board | 115203 _ViaConsole
    --        and not our admin.
    -- Sets: checklist { Ord, Key, Required, Task, Done, State, Missing },
    --       summary { ClubID, Status, Blocking, CanGoActive, MayGoActive }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mylines JSON DEFAULT NULL;
    DECLARE myblocking INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(_ViaConsole, 0) = 1 THEN
        SELECT `Role` INTO mysysrole FROM `Users`
            WHERE `UserID` = _UserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
        IF mysysrole IS NULL OR mysysrole <> 0 THEN
            SELECT 115203 AS exit_code; LEAVE MyProc;
        END IF;
        IF myfound = 0 THEN
            SELECT 117001 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        IF myfound = 0 OR myrole = 0 THEN
            SELECT 117001 AS exit_code; LEAVE MyProc;
        END IF;
        IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
            SELECT 117002 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `ClubChecklistState`(_ClubID, mylines, myblocking);
    SELECT 'checklist' AS _set, j.`Ord`, j.`Key`, j.`Required`, j.`Task`, j.`Done`,
        IF(j.`Done` = 1, 'done', IF(j.`Task` > 0, 'later', 'todo')) AS `State`, j.`Missing`
        FROM JSON_TABLE(mylines, '$[*]' COLUMNS (
            `Ord` INT PATH '$.Ord', `Key` VARCHAR(20) PATH '$.Key', `Required` INT PATH '$.Required', `Task` INT PATH '$.Task',
            `Done` INT PATH '$.Done', `Missing` VARCHAR(200) PATH '$.Missing')) j
        ORDER BY j.`Ord`;
    SELECT 'summary' AS _set, _ClubID AS `ClubID`, mystatus AS `Status`, myblocking AS `Blocking`,
        IF(mystatus = 'setup' AND myblocking = 0, 1, 0) AS `CanGoActive`,
        IF(IFNULL(_ViaConsole, 0) = 1 OR mypres = 1, 1, 0) AS `MayGoActive`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
