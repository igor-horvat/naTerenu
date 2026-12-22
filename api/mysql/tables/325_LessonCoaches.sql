USE `naTerenu`;

-- WHO GIVES PRIVATE LESSONS (task 72; PLAN §4.19 step 1, §6 `LessonCoach`): a coach of the club whom the president or the
-- secretary marks "Daje privatne sate" (ClubLessonCoachSet). One row per (club, coach); no row = no lessons. Only a coach with an
-- ACTIVE coach role (ClubRoles) gives lessons (LessonCoachCheck); switched off, the coach's free slots without a lesson are removed
-- in the same call. WITH A MINOR the rules of tasks 21 and 25 hold on top (LessonCoachMinorsOk: no open child-work ban and a clear,
-- current criminal-record check), never stored here. An erase deletes the coach's row (it is about that account only).
CREATE TABLE IF NOT EXISTS `LessonCoaches` (
    `ClubID`        int(11) UNSIGNED NOT NULL,
    `CoachUserID`   int(11) UNSIGNED NOT NULL,
    `GivesLessons`  tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `SetByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `SetAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `CoachUserID`),
    KEY `IX_LessonCoaches_User` (`CoachUserID`),
    KEY `IX_LessonCoaches_SetBy` (`SetByUserID`),
    CONSTRAINT `FK_LessonCoaches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
