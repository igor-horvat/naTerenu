-- Na Terenu DEMO DATA, part 10: THE CALENDAR of "NK Primjer" (task 16; PLAN §4.7).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoDunning.sql -- also into a database that already
-- holds the demo data of an earlier task. Idempotent: it acts only while the demo club has no event. Written
-- through the real procedures, as the coaches and the secretary; the parents answer through EventReplySet.
-- THE DAYS ARE COUNTED FROM THE DAY IT RUNS, so the coming week always has something to show:
--   * THE SEASON'S SERIES (1.9.2026 - 15.6.2027, Zagreb's wall clock):
--       Trening U9   Tue + Thu 16:30-17:45, Pomoćni teren (trener1)      RSVP until 3 hours before
--       Trening U11  Mon + Wed + Fri 17:00-18:30, Glavni teren, okupljanje 15 min before (trener1)
--                    RSVP until 2 hours before, "Ne dolazim" needs a reason
--       Trening U13  Mon + Wed 18:30-20:00, Glavni teren (trener2)
--   * One-off: Utakmica U11 – NK Varaždin (the next Saturday at least 5 days on, 10:00, away: "Stadion Varaždin",
--     okupljanje 60 min before, RSVP until 48 hours before); Roditeljski sastanak U11 (the next Thursday at least a
--     week on, 19:00, the secretary); Zimski turnir U13 (the next Sunday at least 10 days on, 9:00-15:00, typed
--     place "Dvorana OŠ Centar").
--   * Changes: the U11 training of the next Friday at least 3 days on is CANCELLED ("Teren pod vodom": the U11
--     adults and coaches get the alert now -- no mail from SQL: the API mails only when it makes the change); the
--     U13 training of the next Wednesday at least a week on is MOVED to Thursday 18:30 on Pomoćni teren.
--   * Answers for the next U11 training: Luka -- his mother, "Dolazim"; Ema -- her mother, "Ne dolazim: Bolesna";
--     Leon Božić -- the coach, for a parent who phoned; the U11 training after it: Luka -- his GRANDMOTHER (pratnja).
--     The next U9 training: Filip -- his father. The next U13 training: Dino (his own account) and Nika (her mother,
--     "Ne dolazim: Školski izlet").
SET @de_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @de_new   = IF(@de_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Events` e WHERE e.`ClubID` = @de_club), 1, 0);
SET @de_c1    = IF(@de_new = 1, (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test'), 0);
SET @de_c2    = IF(@de_new = 1, (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener2@naterenu.test'), 0);
SET @de_sec   = IF(@de_new = 1, (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test'), 0);
SET @de_g9    = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1 WHERE g.`ClubID` = @de_club AND g.`Name` = 'U9');
SET @de_g11   = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1 WHERE g.`ClubID` = @de_club AND g.`Name` = 'U11');
SET @de_g13   = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1 WHERE g.`ClubID` = @de_club AND g.`Name` = 'U13');
SET @de_main  = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @de_club AND `Name` = 'Glavni teren');
SET @de_aux   = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @de_club AND `Name` = 'Pomoćni teren');
SET @de_today = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
-- the next day of a weekday (0 Monday ... 6 Sunday) on or after a day
SET @de_fri   = (@de_today + INTERVAL 3 DAY) + INTERVAL ((4 - WEEKDAY(@de_today + INTERVAL 3 DAY) + 7) % 7) DAY;
SET @de_sat   = (@de_today + INTERVAL 5 DAY) + INTERVAL ((5 - WEEKDAY(@de_today + INTERVAL 5 DAY) + 7) % 7) DAY;
SET @de_thu   = (@de_today + INTERVAL 7 DAY) + INTERVAL ((3 - WEEKDAY(@de_today + INTERVAL 7 DAY) + 7) % 7) DAY;
SET @de_wed   = (@de_today + INTERVAL 7 DAY) + INTERVAL ((2 - WEEKDAY(@de_today + INTERVAL 7 DAY) + 7) % 7) DAY;
SET @de_sun   = (@de_today + INTERVAL 10 DAY) + INTERVAL ((6 - WEEKDAY(@de_today + INTERVAL 10 DAY) + 7) % 7) DAY;

CALL `ClubEventCreate`(@de_c1, IFNULL(@de_club, 0), 'training', 'Trening U9', JSON_ARRAY(@de_g9), @de_aux, '', '2026-09-01 16:30:00', '2026-09-01 17:45:00',
    NULL, 2 + 8, '2027-06-15', 1, 3, 0, '', '');
CALL `ClubEventCreate`(@de_c1, IFNULL(@de_club, 0), 'training', 'Trening U11', JSON_ARRAY(@de_g11), @de_main, '', '2026-09-02 17:00:00', '2026-09-02 18:30:00',
    15, 1 + 4 + 16, '2027-06-15', 1, 2, 1, 'Ponesite bočicu vode i kopačke.', '');
CALL `ClubEventCreate`(@de_c2, IFNULL(@de_club, 0), 'training', 'Trening U13', JSON_ARRAY(@de_g13), @de_main, '', '2026-09-02 18:30:00', '2026-09-02 20:00:00',
    NULL, 1 + 4, '2027-06-15', 1, 0, 0, '', '');
CALL `ClubEventCreate`(@de_c1, IFNULL(@de_club, 0), 'match', '', JSON_ARRAY(@de_g11), NULL, 'Stadion Varaždin', CONCAT(@de_sat, ' 10:00:00'), CONCAT(@de_sat, ' 11:30:00'),
    60, 0, NULL, 1, 48, 1, 'Polazak autobusom ispred kluba.', 'NK Varaždin');
CALL `ClubEventCreate`(@de_sec, IFNULL(@de_club, 0), 'meeting', 'Roditeljski sastanak U11', JSON_ARRAY(@de_g11), @de_main, '', CONCAT(@de_thu, ' 19:00:00'), CONCAT(@de_thu, ' 20:00:00'),
    NULL, 0, NULL, 1, 0, 0, 'Klupska prostorija. Dogovor oko zimskog kampa.', '');
CALL `ClubEventCreate`(@de_c2, IFNULL(@de_club, 0), 'tournament', 'Zimski turnir U13', JSON_ARRAY(@de_g13), NULL, 'Dvorana OŠ Centar', CONCAT(@de_sun, ' 09:00:00'), CONCAT(@de_sun, ' 15:00:00'),
    30, 0, NULL, 1, 72, 0, '', '');

SET @de_e9  = (SELECT MAX(`EventID`) FROM `Events` WHERE `ClubID` = @de_club AND `Title` = 'Trening U9' AND @de_new = 1);
SET @de_e11 = (SELECT MAX(`EventID`) FROM `Events` WHERE `ClubID` = @de_club AND `Title` = 'Trening U11' AND @de_new = 1);
SET @de_e13 = (SELECT MAX(`EventID`) FROM `Events` WHERE `ClubID` = @de_club AND `Title` = 'Trening U13' AND @de_new = 1);

CALL `EventCancel`(@de_c1, IFNULL(@de_e11, 0), 'one', @de_fri, 'Teren pod vodom');
CALL `EventUpdate`(@de_c2, IFNULL(@de_e13, 0), 'one', @de_wed, 'training', 'Trening U13', JSON_ARRAY(@de_g13), @de_aux, '',
    CONCAT(@de_wed + INTERVAL 1 DAY, ' 18:30:00'), CONCAT(@de_wed + INTERVAL 1 DAY, ' 20:00:00'), NULL, 1 + 4, '2027-06-15', 1, 0, 0, '', '');

-- the next training of each group still open for answers (tomorrow or later), and the U11 one after it
SET @de_n11  = (@de_today + INTERVAL 1 DAY) + INTERVAL LEAST((0 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7, (2 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7, (4 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7) DAY;
SET @de_n11  = IF(@de_n11 = @de_fri, @de_n11 + INTERVAL 3 DAY, @de_n11);
SET @de_n11b = (@de_n11 + INTERVAL 1 DAY) + INTERVAL LEAST((0 - WEEKDAY(@de_n11 + INTERVAL 1 DAY) + 7) % 7, (2 - WEEKDAY(@de_n11 + INTERVAL 1 DAY) + 7) % 7, (4 - WEEKDAY(@de_n11 + INTERVAL 1 DAY) + 7) % 7) DAY;
SET @de_n11b = IF(@de_n11b = @de_fri, @de_n11b + INTERVAL 3 DAY, @de_n11b);
SET @de_n9   = (@de_today + INTERVAL 1 DAY) + INTERVAL LEAST((1 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7, (3 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7) DAY;
SET @de_n13  = (@de_today + INTERVAL 1 DAY) + INTERVAL LEAST((0 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7, (2 - WEEKDAY(@de_today + INTERVAL 1 DAY) + 7) % 7) DAY;
SET @de_n13  = IF(@de_n13 = @de_wed, @de_n13 + INTERVAL 5 DAY, @de_n13);
SET @de_luka = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @de_club AND `MemberNo` = 5);
SET @de_ema  = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @de_club AND `MemberNo` = 6);
SET @de_fil  = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @de_club AND `MemberNo` = 7);
SET @de_nika = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @de_club AND `MemberNo` = 8);
SET @de_dino = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @de_club AND `MemberNo` = 9);
SET @de_leon = (SELECT m.`MemberID` FROM `ClubMembers` m WHERE m.`ClubID` = @de_club AND m.`Name` = 'Leon' AND m.`Surname` = 'Božić' LIMIT 1);

CALL `EventReplySet`((SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test'), IFNULL(@de_e11, 0), @de_n11, IFNULL(@de_luka, 0), 'yes', '');
CALL `EventReplySet`((SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.kovac@naterenu.test'), IFNULL(@de_e11, 0), @de_n11, IFNULL(@de_ema, 0), 'no', 'Bolesna');
CALL `EventReplySet`(@de_c1, IFNULL(@de_e11, 0), @de_n11, IFNULL(@de_leon, 0), 'yes', 'Mama javila telefonom');
CALL `EventReplySet`((SELECT `UserID` FROM `Users` WHERE `Email` = 'baka.horvat@naterenu.test'), IFNULL(@de_e11, 0), @de_n11b, IFNULL(@de_luka, 0), 'yes', '');
CALL `EventReplySet`((SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.kovac@naterenu.test'), IFNULL(@de_e9, 0), @de_n9, IFNULL(@de_fil, 0), 'yes', '');
CALL `EventReplySet`((SELECT `UserID` FROM `Users` WHERE `Email` = 'dino.maric@naterenu.test'), IFNULL(@de_e13, 0), @de_n13, IFNULL(@de_dino, 0), 'yes', '');
CALL `EventReplySet`((SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.babic@naterenu.test'), IFNULL(@de_e13, 0), @de_n13, IFNULL(@de_nika, 0), 'no', 'Školski izlet');
