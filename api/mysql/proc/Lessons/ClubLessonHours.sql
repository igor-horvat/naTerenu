USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLessonHours`;
DELIMITER $$
CREATE PROCEDURE `ClubLessonHours`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Month       CHAR(6),            -- 'YYYYMM'
    IN _CoachUserID INT UNSIGNED        -- 0 = every coach (the board); a coach always gets only their own
)
MyProc:BEGIN
    -- COACH HOURS (PLAN §4.19 step 6; task 72): the lessons per coach in one month, for the coach (their own) and the board (every
    -- coach): Održani (a lesson with at least one player marked Održan) and their minutes, Nije došao (every marked player a no-show),
    -- Neoznačeni (started, nothing marked yet), Otkazani (cancelled), and the players marked Održan. The console's CSV is this set.
    -- Codes: 117001 | 117002 | 118035-118037 | 118087 the month.
    -- Sets: hours { CoachUserID, CoachName, Month, Held, Minutes, Players, NoShow, Unmarked, Cancelled }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mycoachid INT UNSIGNED DEFAULT IFNULL(_CoachUserID, 0);
    DECLARE myfrom DATE DEFAULT NULL;
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        IF mycoach = 0 THEN
            SELECT 117002 AS exit_code; LEAVE MyProc;
        END IF;
        SET mycoachid = _UserID;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Month, '') NOT REGEXP '^[0-9]{6}$' OR CAST(SUBSTRING(_Month, 5, 2) AS UNSIGNED) NOT BETWEEN 1 AND 12 THEN
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    SET myfrom = STR_TO_DATE(CONCAT(_Month, '01'), '%Y%m%d');
    SELECT 'hours' AS _set, x.`CoachUserID`, MAX(x.`CoachName`) AS `CoachName`, _Month AS `Month`,
           CAST(SUM(IF(x.`Status` = 'booked' AND x.`Held` > 0, 1, 0)) AS UNSIGNED) AS `Held`,
           CAST(SUM(IF(x.`Status` = 'booked' AND x.`Held` > 0, x.`Minutes`, 0)) AS UNSIGNED) AS `Minutes`,
           CAST(SUM(IF(x.`Status` = 'booked', x.`Held`, 0)) AS UNSIGNED) AS `Players`,
           CAST(SUM(IF(x.`Status` = 'booked' AND x.`Held` = 0 AND x.`NoShow` > 0, 1, 0)) AS UNSIGNED) AS `NoShow`,
           CAST(SUM(IF(x.`Status` = 'booked' AND x.`Held` = 0 AND x.`NoShow` = 0 AND x.`StartLocal` <= mynow, 1, 0)) AS UNSIGNED) AS `Unmarked`,
           CAST(SUM(IF(x.`Status` = 'cancelled', 1, 0)) AS UNSIGNED) AS `Cancelled`
        FROM (SELECT l.`LessonID`, l.`CoachUserID`, l.`CoachName`, l.`Minutes`, l.`StartLocal`, l.`Status`,
                     IFNULL(SUM(IF(lp.`Live` = 1 AND lp.`Outcome` = 'held', 1, 0)), 0) AS `Held`,
                     IFNULL(SUM(IF(lp.`Live` = 1 AND lp.`Outcome` = 'no_show', 1, 0)), 0) AS `NoShow`
              FROM `Lessons` l LEFT JOIN `LessonPlayers` lp ON lp.`LessonID` = l.`LessonID`
              WHERE l.`ClubID` = _ClubID AND (mycoachid = 0 OR l.`CoachUserID` = mycoachid)
                AND l.`StartLocal` >= TIMESTAMP(myfrom) AND l.`StartLocal` < TIMESTAMP(myfrom + INTERVAL 1 MONTH)
              GROUP BY l.`LessonID`, l.`CoachUserID`, l.`CoachName`, l.`Minutes`, l.`StartLocal`, l.`Status`) x
        GROUP BY x.`CoachUserID`
        ORDER BY MAX(x.`CoachName`);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
