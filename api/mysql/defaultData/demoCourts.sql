USE `naTerenu`;
-- Na Terenu DEMO DATA, task 70 -- TK PRIMJER'S COURTS AND BOOKINGS (the code profile only; loaded by bin/seedDemo.sh after
-- demoTennis.sql). PLAN §4.18.
--   * three courts of kind 'court' (zemlja, outdoor; lights on Teren 1 and 2), each serving the Tenis section
--   * the club's opening hours in two periods: Zima (1.11.-31.3.: weekdays 08-22, weekends 08-20) and Ljeto (1.4.-31.10.:
--     07-22 every day) -- the one that holds today and the next one, so the demo always has hours
--   * the rules: none saved, so the defaults (60-minute slots, 1-2 hours, 7 days ahead, 2 open bookings, cancel until 24 h
--     before, members see "zauzeto")
--   * a training series of Teniska škola U10 on Teren 2, weekdays 16:00-18:00 (it blocks those slots by itself)
--   * the board's weekly block on Teren 3: Mondays 07:00-09:00 "Održavanje terena"
--   * two bookings: Boris Lobić (igrac.tk@) on Teren 1 the day after tomorrow 19:00-20:00 with a guest, and Mia Servić (booked by
--     mama.servic@) on Teren 1 tomorrow 17:00-18:00. Tomorrow 18:00-19:00 on Teren 1 stays free (the task's check books it).
-- Runs once: only when TK Primjer exists and has no court yet. All @naterenu.test.
SET @tc_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer');
SET @tc_ok = (@tc_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Places` WHERE `ClubID` = @tc_club AND `Kind` = 'court'));
SET @tc_pres  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.tk@naterenu.test');
SET @tc_coach = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener.tk@naterenu.test');
SET @tc_mama  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.servic@naterenu.test');
SET @tc_igrac = (SELECT `UserID` FROM `Users` WHERE `Email` = 'igrac.tk@naterenu.test');
SET @tc_section = (SELECT `SectionID` FROM `Sections` WHERE `ClubID` = @tc_club AND `Sport` = 'Tenis');
SET @tc_u10 = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @tc_club AND `Name` = 'Teniska škola U10');
SET @tc_today = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));

INSERT INTO `Places` (`ClubID`, `Name`, `Address`, `Kind`, `Active`, `Surface`, `Indoor`, `Lights`, `Bookable`)
              SELECT @tc_club, 'Teren 1', 'Teniski centar Primjer', 'court', 1, 'clay', 0, 1, 1 FROM DUAL WHERE @tc_ok
    UNION ALL SELECT @tc_club, 'Teren 2', 'Teniski centar Primjer', 'court', 1, 'clay', 0, 1, 1 FROM DUAL WHERE @tc_ok
    UNION ALL SELECT @tc_club, 'Teren 3', 'Teniski centar Primjer', 'court', 1, 'clay', 0, 0, 1 FROM DUAL WHERE @tc_ok;
SET @tc_c1 = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @tc_club AND `Name` = 'Teren 1' AND `Kind` = 'court');
SET @tc_c2 = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @tc_club AND `Name` = 'Teren 2' AND `Kind` = 'court');
SET @tc_c3 = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @tc_club AND `Name` = 'Teren 3' AND `Kind` = 'court');
INSERT INTO `CourtSections` (`PlaceID`, `SectionID`)
    SELECT p.`PlaceID`, @tc_section FROM `Places` p WHERE @tc_ok AND p.`PlaceID` IN (@tc_c1, @tc_c2, @tc_c3);

-- the winter that holds today (or the next one) and the summer that holds today (or the next one)
SET @tc_wy = YEAR(@tc_today) - IF(MONTH(@tc_today) <= 3, 1, 0);
SET @tc_sy = YEAR(@tc_today) + IF(MONTH(@tc_today) >= 11, 1, 0);
INSERT INTO `CourtPeriods` (`ClubID`, `PlaceID`, `Name`, `FromDate`, `ToDate`)
              SELECT @tc_club, NULL, 'Zima', MAKEDATE(@tc_wy, 1) + INTERVAL 10 MONTH, MAKEDATE(@tc_wy + 1, 1) + INTERVAL 3 MONTH - INTERVAL 1 DAY FROM DUAL WHERE @tc_ok
    UNION ALL SELECT @tc_club, NULL, 'Ljeto', MAKEDATE(@tc_sy, 1) + INTERVAL 3 MONTH, MAKEDATE(@tc_sy, 1) + INTERVAL 10 MONTH - INTERVAL 1 DAY FROM DUAL WHERE @tc_ok;
SET @tc_winter = (SELECT `PeriodID` FROM `CourtPeriods` WHERE `ClubID` = @tc_club AND `Name` = 'Zima' ORDER BY `PeriodID` DESC LIMIT 1);
SET @tc_summer = (SELECT `PeriodID` FROM `CourtPeriods` WHERE `ClubID` = @tc_club AND `Name` = 'Ljeto' ORDER BY `PeriodID` DESC LIMIT 1);
INSERT INTO `CourtHours` (`PeriodID`, `Weekday`, `OpensAt`, `ClosesAt`)
    SELECT @tc_winter, d.`wd`, '08:00:00', IF(d.`wd` >= 5, '20:00:00', '22:00:00')
    FROM (SELECT 0 AS `wd` UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) d WHERE @tc_ok
    UNION ALL
    SELECT @tc_summer, d.`wd`, '07:00:00', '22:00:00'
    FROM (SELECT 0 AS `wd` UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) d WHERE @tc_ok;

-- the U10 school's training series on Teren 2: weekdays (bits 0-4) 16:00-18:00, from a week ago for three months
SET @tc_first = @tc_today - INTERVAL 7 DAY + INTERVAL ((7 - WEEKDAY(@tc_today - INTERVAL 7 DAY)) % 7) DAY;
INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceID`, `PlaceText`, `StartLocal`, `EndLocal`, `MeetMinutes`, `RepeatDays`, `RepeatUntil`,
                      `RsvpOn`, `RsvpDeadlineHours`, `RsvpReasonNeeded`, `Note`, `Opponent`, `CreatedByUserID`)
    SELECT @tc_club, 'training', 'Trening Teniska škola U10', @tc_c2, '', TIMESTAMP(@tc_first, '16:00:00'), TIMESTAMP(@tc_first, '18:00:00'), NULL,
           31, @tc_today + INTERVAL 90 DAY, 1, 2, 0, 'Reketi i tenisice za zemljanu podlogu.', '', @tc_coach FROM DUAL WHERE @tc_ok;
SET @tc_event = IF(@tc_ok, LAST_INSERT_ID(), NULL);
INSERT INTO `EventGroups` (`EventID`, `GroupID`) SELECT @tc_event, @tc_u10 FROM DUAL WHERE @tc_ok AND @tc_event IS NOT NULL;

-- the board's weekly block on Teren 3: Mondays (bit 0) 07:00-09:00
SET @tc_mon = @tc_today + INTERVAL ((7 - WEEKDAY(@tc_today)) % 7) DAY;
INSERT INTO `CourtBlocks` (`ClubID`, `PlaceID`, `Reason`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`, `CreatedByUserID`)
    SELECT @tc_club, @tc_c3, 'Održavanje terena', TIMESTAMP(@tc_mon, '07:00:00'), TIMESTAMP(@tc_mon, '09:00:00'), 1, @tc_today + INTERVAL 180 DAY, @tc_pres
    FROM DUAL WHERE @tc_ok;

-- two bookings on Teren 1 (never tomorrow 18:00-19:00)
SET @tc_boris = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tc_club AND `MemberNo` = 2);
SET @tc_mia   = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tc_club AND `MemberNo` = 3);
INSERT INTO `Bookings` (`ClubID`, `PlaceID`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `ForMemberID`, `ForName`, `BookedByUserID`, `BookedByName`, `Source`, `Status`)
    SELECT @tc_club, @tc_c1, TIMESTAMP(@tc_today + INTERVAL 2 DAY, '19:00:00'), TIMESTAMP(@tc_today + INTERVAL 2 DAY, '20:00:00'),
           CONVERT_TZ(TIMESTAMP(@tc_today + INTERVAL 2 DAY, '19:00:00'), 'Europe/Zagreb', 'UTC'), CONVERT_TZ(TIMESTAMP(@tc_today + INTERVAL 2 DAY, '20:00:00'), 'Europe/Zagreb', 'UTC'),
           @tc_boris, 'Boris Lobić', @tc_igrac, 'Boris Lobić', 'member', 'booked' FROM DUAL WHERE @tc_ok;
SET @tc_b1 = IF(@tc_ok, LAST_INSERT_ID(), NULL);
INSERT INTO `BookingPlayers` (`BookingID`, `Ord`, `MemberID`, `GuestName`) SELECT @tc_b1, 1, NULL, 'Marko (gost)' FROM DUAL WHERE @tc_ok AND @tc_b1 IS NOT NULL;
INSERT INTO `Bookings` (`ClubID`, `PlaceID`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `ForMemberID`, `ForName`, `BookedByUserID`, `BookedByName`, `Source`, `Status`)
    SELECT @tc_club, @tc_c1, TIMESTAMP(@tc_today + INTERVAL 1 DAY, '17:00:00'), TIMESTAMP(@tc_today + INTERVAL 1 DAY, '18:00:00'),
           CONVERT_TZ(TIMESTAMP(@tc_today + INTERVAL 1 DAY, '17:00:00'), 'Europe/Zagreb', 'UTC'), CONVERT_TZ(TIMESTAMP(@tc_today + INTERVAL 1 DAY, '18:00:00'), 'Europe/Zagreb', 'UTC'),
           @tc_mia, 'Mia Servić', @tc_mama, TRIM(CONCAT((SELECT `Name` FROM `Users` WHERE `UserID` = @tc_mama), ' ', (SELECT `Surname` FROM `Users` WHERE `UserID` = @tc_mama))),
           'member', 'booked' FROM DUAL WHERE @tc_ok;

SELECT IF(@tc_ok, 'demo courts loaded', 'demo courts NOT loaded: TK Primjer is not there, or it has courts') AS `Result`;
