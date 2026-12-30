USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLessonCoachSet`;
DELIMITER $$
CREATE PROCEDURE `ClubLessonCoachSet`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _CoachUserID INT UNSIGNED,
    IN _Gives       TINYINT UNSIGNED     -- 1 = Daje privatne sate, 0 = no longer
)
MyProc:BEGIN
    -- "DAJE PRIVATNE SATE" (PLAN §4.19 step 1; task 72): the PRESIDENT or the SECRETARY marks a coach of the club (an active coach
    -- role) as one who gives private lessons, or takes the mark away. Taken away, the coach's FUTURE FREE TIMES go (LessonSlots
    -- 'removed': nobody books them, the court is free again); a lesson already booked stays until the coach or the board cancels it.
    -- Codes: 117001 | 117002 not the president or the secretary | 117003 | 117004 | 118035-118037 | 118084 not a coach of the club.
    -- Sets: coach { CoachUserID, GivesLessons, SlotsRemoved }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mygives TINYINT UNSIGNED DEFAULT IF(IFNULL(_Gives, 0) = 1, 1, 0);
    DECLARE myremoved INT UNSIGNED DEFAULT 0;
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubLessonCoachSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
                   WHERE r.`ClubID` = _ClubID AND r.`UserID` = IFNULL(_CoachUserID, 0) AND r.`Role` = 'coach' AND r.`Active` = 1) THEN
        SELECT 118084 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    INSERT INTO `LessonCoaches` (`ClubID`, `CoachUserID`, `GivesLessons`, `SetByUserID`, `SetAt`)
        VALUES (_ClubID, _CoachUserID, mygives, _UserID, UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE `GivesLessons` = mygives, `SetByUserID` = _UserID, `SetAt` = UTC_TIMESTAMP();
    IF mygives = 0 THEN
        UPDATE `LessonSlots` s SET s.`Status` = 'removed', s.`RemovedAt` = UTC_TIMESTAMP(), s.`RemovedByUserID` = _UserID
            WHERE s.`ClubID` = _ClubID AND s.`CoachUserID` = _CoachUserID AND s.`Status` = 'open' AND s.`StartLocal` > mynow
              AND NOT EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = s.`SlotID` AND l.`Live` = 1);
        SET myremoved = ROW_COUNT();
    END IF;
    COMMIT;
    SELECT 'coach' AS _set, _CoachUserID AS `CoachUserID`, mygives AS `GivesLessons`, myremoved AS `SlotsRemoved`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
