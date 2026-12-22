USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonCoachMinorsOk`;
DELIMITER $$
CREATE PROCEDURE `LessonCoachMinorsOk`(
    IN  _ClubID      INT UNSIGNED,
    IN  _CoachUserID INT UNSIGNED,
    IN  _AsOf        DATE,              -- the lesson's day (NULL = today, Zagreb)
    OUT _Ok          TINYINT UNSIGNED,
    OUT _Why         VARCHAR(10)        -- '' | ban | missing | expired: for the coach's OWN page only (LessonsCoachGet)
)
MyProc:BEGIN
    -- sensitive-exempt: of the criminal-record data it reads only YES / NO -- "may this coach give a private lesson to a minor on that day" (no ban in force, a clear, current posebno uvjerenje on file) -- and, for the coach's own page, which of the three is missing; no date, no content, no ban row and no check row leaves it
    -- INTERNAL (task 72, PLAN §4.19 step 1, §4.13): THE RULES OF TASKS 21 AND 25 FOR A LESSON WITH A MINOR. The coach may not when
    --   ban      a child-work ban of the club is in force (ChildWorkBans, not lifted; task 21's rule: ChildWorkBanAssignCheck)
    --   missing  no clear criminal-record check is on file (BackgroundChecks: issued, Clear 1)
    --   expired  there is one, but its next check is due before that day (NextCheckOn < the day; CoachWarningsFill's noCheck)
    -- LessonBook refuses a minor's lesson with one neutral code (118094) that names none of them; the board's list says only yes /
    -- no (ClubLessonsGet, as the coach register's noCheck warning); the coach reads why on their own page. Selects nothing.
    DECLARE myasof DATE DEFAULT IFNULL(_AsOf, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    SET _Ok = 0, _Why = '';
    IF EXISTS (SELECT 1 FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`UserID` = _CoachUserID AND w.`LiftedAt` IS NULL) THEN
        SET _Why = 'ban';
    ELSEIF NOT EXISTS (SELECT 1 FROM `BackgroundChecks` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = _CoachUserID AND b.`Clear` = 1
                       AND b.`IssuedOn` IS NOT NULL) THEN
        SET _Why = 'missing';
    ELSEIF NOT EXISTS (SELECT 1 FROM `BackgroundChecks` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = _CoachUserID AND b.`Clear` = 1
                       AND b.`IssuedOn` IS NOT NULL AND (b.`NextCheckOn` IS NULL OR b.`NextCheckOn` >= myasof)) THEN
        SET _Why = 'expired';
    ELSE
        SET _Ok = 1;
    END IF;
END $$

DELIMITER ;
