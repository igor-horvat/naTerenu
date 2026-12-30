USE `naTerenu`;
-- Na Terenu DEMO DATA, task 83 -- NK PRIMJER'S VOLUNTEERS (the code profile only; loaded by bin/seedDemo.sh after the members).
-- PLAN §4.28. THROUGH THE REAL PROCS, called by the people who would do it:
--   the president makes "Uređenje igrališta" (two weeks back to two weeks on, 9-13 h, physical work, trener1 leads it) and
--   "Pomoć trenerima U9" (work with children, long-term: from today for three months); mama.maric gives the written consent for Dino
--   (16) in the app; Dino signs himself up for Uređenje igrališta, mama.horvat signs herself up (and asks for a written contract);
--   the president accepts both; trener1 enters 3 h for Dino and 2 h for mama.horvat a week ago; mama.horvat confirms hers, Dino's
--   wait for him (Moje › Volontiranje); mama.horvat asks for a confirmation (the console's Volonteri › Zahtjevi).
-- Nobody is on Pomoć trenerima U9 yet: a sign-up there needs the president's record of a clear posebno uvjerenje before it is accepted.
-- Runs once: only when NK Primjer has no volunteering action yet. All @naterenu.test.
SET @dv_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dv_ok   = (@dv_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `VolunteerActions` WHERE `ClubID` = @dv_club));
SET @dv_pres = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test'), 0);
SET @dv_coach = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test'), 0);
SET @dv_mama = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test'), 0);
SET @dv_maric = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.maric@naterenu.test'), 0);
SET @dv_dino = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'dino.maric@naterenu.test'), 0);
SET @dv_done = 0;

DROP PROCEDURE IF EXISTS `DemoVolunteersSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoVolunteersSeed`()
MyProc:BEGIN
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myfield, mydinom, mymamam, mydinos, mymamas, mydinoh, mymamah, mymamav INT UNSIGNED DEFAULT 0;
    IF NOT @dv_ok OR IFNULL(@dv_pres, 0) = 0 OR IFNULL(@dv_coach, 0) = 0 OR IFNULL(@dv_mama, 0) = 0 OR IFNULL(@dv_dino, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    -- the procs answer with result sets; a demo load reads none of them, so each call's sets are thrown away by the client
    CALL `ClubVolunteerActionSave`(@dv_pres, @dv_club, 0, 'Uređenje igrališta', 'Bojanje klupa i ograde uz pomoćno igralište, sadnja živice.',
        'Radna odjeća; alat i boju daje klub.', 'Stadion NK Primjer, pomoćno igralište', mytoday - INTERVAL 14 DAY, '09:00', mytoday + INTERVAL 14 DAY, '13:00',
        8, @dv_coach, 0, 0, 0, '', 0, 0, 0, '', 'physical');
    SET myfield = (SELECT MAX(`ActionID`) FROM `VolunteerActions` WHERE `ClubID` = @dv_club);
    CALL `ClubVolunteerActionSave`(@dv_pres, @dv_club, 0, 'Pomoć trenerima U9', 'Pomoć trenerima na treninzima U9 dvaput tjedno: postavljanje terena, okupljanje djece.',
        'Strpljenje s djecom; dolazak barem dvaput mjesečno.', 'Stadion NK Primjer', mytoday, '17:00', mytoday + INTERVAL 90 DAY, '18:30',
        2, @dv_coach, 1, 1, 0, '', 0, 0, 0, '', 'social');
    -- Dino is 16: his mother's written consent first (čl. 12(1)), in the app's Moje › Volontiranje
    SET mydinom = (SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                   WHERE m.`ClubID` = @dv_club AND p.`UserID` = @dv_dino LIMIT 1);
    SET mymamam = (SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                   WHERE m.`ClubID` = @dv_club AND p.`UserID` = @dv_mama LIMIT 1);
    IF IFNULL(mydinom, 0) > 0 AND IFNULL(@dv_maric, 0) > 0 THEN
        CALL `MemberConsentSet`(@dv_maric, mydinom, '[{"Purpose":"volunteering","Given":1,"Version":"2026-12-27"}]', 'demo', 'app', 'hr');
        CALL `VolunteerSignUp`(@dv_dino, myfield, mydinom, NULL, NULL, 0, 0);
        SET mydinos = IFNULL((SELECT MAX(s.`SignupID`) FROM `VolunteerSignups` s INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
                              WHERE s.`ActionID` = myfield AND v.`MemberID` = mydinom), 0);
    END IF;
    IF IFNULL(mymamam, 0) > 0 THEN
        CALL `VolunteerSignUp`(@dv_mama, myfield, mymamam, NULL, 'f', 0, 1);
    ELSE
        CALL `VolunteerSignUp`(@dv_mama, myfield, 0, '1985-04-18', 'f', 0, 1);
    END IF;
    SET mymamas = IFNULL((SELECT MAX(s.`SignupID`) FROM `VolunteerSignups` s INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
                          WHERE s.`ActionID` = myfield AND (v.`UserID` = @dv_mama OR v.`MemberID` = mymamam)), 0);
    IF mydinos > 0 THEN
        CALL `ClubVolunteerDecide`(@dv_pres, mydinos, 0, 0, 'accept', '');
        CALL `VolunteerHoursSave`(@dv_coach, 0, mydinos, mytoday - INTERVAL 7 DAY, '09:00', '12:00');
    END IF;
    IF mymamas > 0 THEN
        CALL `ClubVolunteerDecide`(@dv_pres, mymamas, 0, 0, 'accept', '');
        CALL `VolunteerHoursSave`(@dv_coach, 0, mymamas, mytoday - INTERVAL 7 DAY, '10:00', '12:00');
        SET mymamah = IFNULL((SELECT MAX(`HoursID`) FROM `VolunteerHours` WHERE `SignupID` = mymamas), 0);
        IF mymamah > 0 THEN
            CALL `VolunteerHoursConfirm`(@dv_mama, mymamah, 'confirm', '');
        END IF;
        SET mymamav = (SELECT `VolunteerID` FROM `VolunteerSignups` WHERE `SignupID` = mymamas);
        CALL `VolunteerConfirmationAsk`(@dv_mama, mymamav, NULL, NULL);
    END IF;
    SET @dv_done = (SELECT COUNT(*) FROM `VolunteerHours` h INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID` WHERE a.`ClubID` = @dv_club);
END $$
DELIMITER ;
CALL `DemoVolunteersSeed`();
DROP PROCEDURE IF EXISTS `DemoVolunteersSeed`;

SELECT IF(@dv_ok AND @dv_done = 2 AND (SELECT COUNT(*) FROM `VolunteerActions` WHERE `ClubID` = @dv_club) = 2,
          'demo volunteers loaded', 'demo volunteers NOT loaded: NK Primjer has volunteering actions already (or its people are missing)') AS `Result`;
