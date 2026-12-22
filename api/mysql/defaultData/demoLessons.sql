USE `naTerenu`;
-- Na Terenu DEMO DATA, task 72 -- TK PRIMJER'S PRIVATE LESSONS (the code profile only; loaded by bin/seedDemo.sh after
-- demoCourts.sql). PLAN §4.19. THROUGH THE REAL PROCS (each refuses -- 117001 -- when the guard is off: the user 0).
--   * Toni Reketić (trener.tk@) gives private lessons (the president's mark); he still has NO criminal-record check (task 21's
--     demo), so a lesson for a minor with him is refused (118094) until the club records one
--   * his type "Privatni sat 60 min" (1 player, 25,00 EUR) with a pack of 5 for 110,00 EUR valid 10 weeks; the club's type "Sat u
--     paru 60 min" (2 players, 15,00 EUR each)
--   * the club bills a lesson AFTER IT TOOK PLACE (Održan / Nije došao), so the demo's booking makes no charge yet
--   * his free times: Thursdays 10:00-12:00 in two slots of an hour, WITHOUT A COURT, four weeks (never a court: the courts' own
--     demo and specs keep every court free)
--   * Boris Lobić (igrac.tk@) booked the first of them, a single lesson
-- Runs once: only when TK Primjer exists and has no lesson coach yet. All @naterenu.test.
SET @tl_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer');
SET @tl_ok = (@tl_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `LessonCoaches` WHERE `ClubID` = @tl_club));
SET @tl_pres  = IF(@tl_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.tk@naterenu.test'), 0);
SET @tl_coach = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener.tk@naterenu.test');
SET @tl_igrac = IF(@tl_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'igrac.tk@naterenu.test'), 0);
SET @tl_by    = IF(@tl_ok, @tl_coach, 0);
SET @tl_boris = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tl_club AND `MemberNo` = 2);
SET @tl_today = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
-- the next Thursday at least two days on (WEEKDAY: Monday 0, Thursday 3)
SET @tl_d = MOD(3 - WEEKDAY(@tl_today) + 7, 7);
SET @tl_thu = @tl_today + INTERVAL IF(@tl_d < 2, @tl_d + 7, @tl_d) DAY;

CALL `ClubLessonCoachSet`(IFNULL(@tl_pres, 0), @tl_club, @tl_coach, 1);
CALL `ClubLessonSettingsSave`(IFNULL(@tl_pres, 0), @tl_club, 'held', 8, 24, 'all', 0);
CALL `LessonTypeSave`(IFNULL(@tl_by, 0), @tl_club, 0, @tl_coach, 'Privatni sat 60 min', 60, 1, 2500, 1, '[{"OfferID": null, "Lessons": 5, "PriceCents": 11000, "ValidWeeks": 10}]');
CALL `LessonTypeSave`(IFNULL(@tl_pres, 0), @tl_club, 0, 0, 'Sat u paru 60 min', 60, 2, 1500, 1, '[]');
CALL `LessonSlotsOpen`(IFNULL(@tl_by, 0), @tl_club, @tl_coach, 0, TIMESTAMP(@tl_thu, '10:00:00'), TIMESTAMP(@tl_thu, '12:00:00'), 60, @tl_thu + INTERVAL 21 DAY);
SET @tl_type = (SELECT `TypeID` FROM `LessonTypes` WHERE `ClubID` = @tl_club AND `CoachUserID` = @tl_coach AND `Name` = 'Privatni sat 60 min' ORDER BY `TypeID` LIMIT 1);
SET @tl_slot = (SELECT `SlotID` FROM `LessonSlots` WHERE `ClubID` = @tl_club AND `CoachUserID` = @tl_coach AND `StartLocal` = TIMESTAMP(@tl_thu, '10:00:00') AND `Status` = 'open' LIMIT 1);
CALL `LessonBook`(IFNULL(@tl_igrac, 0), IFNULL(@tl_slot, 0), IFNULL(@tl_type, 0), IFNULL(@tl_boris, 0), 0, 0);

SELECT IF(@tl_ok AND EXISTS (SELECT 1 FROM `Lessons` WHERE `ClubID` = @tl_club AND `Status` = 'booked'), 'demo lessons loaded',
          'demo lessons NOT loaded: TK Primjer is not there, or it has lessons') AS `Result`;
