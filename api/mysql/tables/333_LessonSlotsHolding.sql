USE `naTerenu`;

-- THE LESSON SLOTS THAT HOLD A COURT (task 72; PLAN §4.19 step 3) -- THE ONE RULE, read by CourtBusyFill (the day's sheet, the
-- booking's events-and-blocks check), under BookingCreate's lock of the court and under LessonSlotsOpen's: an OPEN slot on a court
-- that has a live lesson, or whose coach still gives lessons (LessonCoaches.GivesLessons with an active coach role in the club).
-- A slot of a coach who stopped giving lessons (or lost the role) frees its court by itself unless a lesson is booked in it.
-- A view loads after the tables it reads (as 246_ / 247_).
CREATE OR REPLACE VIEW `LessonSlotsHolding` AS
    SELECT s.`SlotID`, s.`ClubID`, s.`PlaceID`, s.`CoachUserID`, s.`StartLocal`, s.`EndLocal`
    FROM `LessonSlots` s
    WHERE s.`Status` = 'open' AND s.`PlaceID` IS NOT NULL
      AND (EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = s.`SlotID` AND l.`Live` = 1)
           OR EXISTS (SELECT 1 FROM `LessonCoaches` lc
                      INNER JOIN `ClubRoles` r ON r.`ClubID` = lc.`ClubID` AND r.`UserID` = lc.`CoachUserID` AND r.`Role` = 'coach' AND r.`Active` = 1
                      WHERE lc.`ClubID` = s.`ClubID` AND lc.`CoachUserID` = s.`CoachUserID` AND lc.`GivesLessons` = 1));
