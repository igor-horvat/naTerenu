USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonCoachCheck`;
DELIMITER $$
CREATE PROCEDURE `LessonCoachCheck`(
    IN  _ClubID      INT UNSIGNED,
    IN  _CoachUserID INT UNSIGNED,
    OUT _Ok          TINYINT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 72, PLAN §4.19 step 1): DOES THIS PERSON GIVE PRIVATE LESSONS IN THIS CLUB NOW: an ACTIVE coach role there,
    -- an account not erased, and the board's mark "Daje privatne sate" (LessonCoaches.GivesLessons, set by the president or the
    -- secretary: ClubLessonCoachSet). A coach whose role ended gives none, whatever the mark says. Selects nothing.
    SET _Ok = IF(EXISTS (SELECT 1 FROM `LessonCoaches` lc
                         INNER JOIN `ClubRoles` r ON r.`ClubID` = lc.`ClubID` AND r.`UserID` = lc.`CoachUserID` AND r.`Role` = 'coach' AND r.`Active` = 1
                         INNER JOIN `Users` u ON u.`UserID` = lc.`CoachUserID` AND u.`DeletedAt` IS NULL
                         WHERE lc.`ClubID` = _ClubID AND lc.`CoachUserID` = IFNULL(_CoachUserID, 0) AND lc.`GivesLessons` = 1), 1, 0);
END $$

DELIMITER ;
