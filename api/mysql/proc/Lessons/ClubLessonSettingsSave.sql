USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLessonSettingsSave`;
DELIMITER $$
CREATE PROCEDURE `ClubLessonSettingsSave`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _BillAt      VARCHAR(10),        -- booking | held
    IN _DueDays     SMALLINT UNSIGNED,  -- 0..90
    IN _CancelHours SMALLINT UNSIGNED,  -- 0..168: a member cancels until this many hours before the start
    IN _LateCancel  VARCHAR(10),        -- none | half | all
    IN _NoShowCents INT UNSIGNED        -- 0..100000
)
MyProc:BEGIN
    -- HOW THE CLUB BILLS ITS PRIVATE LESSONS (PLAN §4.19 step 5; task 72): the PRESIDENT or the TREASURER (as the court prices). A
    -- single lesson is charged AT BOOKING or AFTER IT TOOK PLACE (Održan / Nije došao); the member cancels in the app until
    -- CancelHours before the start; a later cancel (the coach's or the board's, for one player) owes the late rule's part, a no-show
    -- the whole price and the no-show fee. Nothing booked before changes (each player's price is frozen). lessonRules.ts
    -- settingsRefusal is the twin.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118100 the values. Sets: settings { the five }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubLessonSettingsSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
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
    IF IFNULL(_BillAt, '') NOT IN ('booking', 'held') OR IFNULL(_LateCancel, '') NOT IN ('none', 'half', 'all')
       OR _DueDays IS NULL OR _DueDays > 90 OR _CancelHours IS NULL OR _CancelHours > 168
       OR _NoShowCents IS NULL OR _NoShowCents > 100000 THEN
        SELECT 118100 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `LessonSettings` (`ClubID`, `BillAt`, `DueDays`, `CancelHours`, `LateCancel`, `NoShowCents`)
        VALUES (_ClubID, _BillAt, _DueDays, _CancelHours, _LateCancel, _NoShowCents)
        ON DUPLICATE KEY UPDATE `BillAt` = _BillAt, `DueDays` = _DueDays, `CancelHours` = _CancelHours, `LateCancel` = _LateCancel,
            `NoShowCents` = _NoShowCents;
    SELECT 'settings' AS _set, s.`BillAt`, s.`DueDays`, s.`CancelHours`, s.`LateCancel`, s.`NoShowCents`
        FROM `LessonSettings` s WHERE s.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
