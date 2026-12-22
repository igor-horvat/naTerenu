USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonSettingsRead`;
DELIMITER $$
CREATE PROCEDURE `LessonSettingsRead`(
    IN  _ClubID      INT UNSIGNED,
    OUT _BillAt      VARCHAR(10),
    OUT _DueDays     SMALLINT UNSIGNED,
    OUT _CancelHours SMALLINT UNSIGNED,
    OUT _LateCancel  VARCHAR(10),
    OUT _NoShowCents INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 72, PLAN §4.19 steps 5 and 9): HOW THE CLUB BILLS ITS PRIVATE LESSONS, with the defaults where the club saved
    -- none (no row in LessonSettings). lessonRules.ts DEFAULT_LESSON_SETTINGS is the twin (lessons.spec.ts reads these values).
    -- Selects nothing.
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    -- LESSON-DEFAULTS-BEGIN
    SET _BillAt = 'booking', _DueDays = 8, _CancelHours = 24, _LateCancel = 'all', _NoShowCents = 0;
    -- LESSON-DEFAULTS-END
    SELECT s.`BillAt`, s.`DueDays`, s.`CancelHours`, s.`LateCancel`, s.`NoShowCents`
        INTO _BillAt, _DueDays, _CancelHours, _LateCancel, _NoShowCents
        FROM `LessonSettings` s WHERE s.`ClubID` = _ClubID LIMIT 1;
END $$

DELIMITER ;
