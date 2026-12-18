-- Na Terenu DEMO DATA, part 13: THE CLUB'S ANNOUNCEMENTS of "NK Primjer" (task 19; PLAN §4.10).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoChat.sql -- also into a database that already holds the demo data
-- of an earlier task. Idempotent: it acts only while the demo club has no announcement. Written THROUGH THE REAL PROCEDURES
-- (ClubAnnouncementCreate / Correct / Withdraw / SeenSet / PrefsSave), so the recipients, alerts and the mail queue are what
-- the API would have made -- the running API's minute job then mails the queued ones (logged only in the code profile):
--   1. the PRESIDENT to the whole club (parents, players, coaches, the board): "Godišnja skupština kluba" (3 days ago);
--   2. the SECRETARY to U11's parents, IMPORTANT: "Roditeljski sastanak U11" -- Luka's grandmother (pratnja) gets it too, and
--      the club's typed contacts without an account by mail; Luka's MOTHER HAS OPENED IT (she is in "seen by");
--   3. the U13 COACH to U13's players and parents: "Turnir u Poreču" -- CORRECTED once (the old text is kept);
--   4. the SECRETARY to U9's parents: "Trening u subotu" -- WITHDRAWN ("Pogrešan datum");
--   and Luka's FATHER has switched NK Primjer's announcement mail off (an important one still reaches him by mail).
SET @da_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @da_new  = IF(@da_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `ClubAnnouncements` a WHERE a.`ClubID` = @da_club), 1, 0);
SET @da_pres = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @da_taj  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @da_t2   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener2@naterenu.test');
SET @da_ana  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test');
SET @da_ivan = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.horvat@naterenu.test');
SET @da_u9   = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @da_club AND g.`Name` = 'U9' AND g.`Active` = 1 LIMIT 1);
SET @da_u11  = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @da_club AND g.`Name` = 'U11' AND g.`Active` = 1 LIMIT 1);
SET @da_u13  = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @da_club AND g.`Name` = 'U13' AND g.`Active` = 1 LIMIT 1);

DROP PROCEDURE IF EXISTS `DemoAnnouncementsSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoAnnouncementsSeed`()
MyProc:BEGIN
    DECLARE myid INT UNSIGNED DEFAULT 0;
    IF @da_new <> 1 OR @da_u11 IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubAnnouncementPrefsSave`(@da_ivan, @da_club, NULL, 0);

    CALL `ClubAnnouncementCreate`(@da_pres, @da_club, 'Godišnja skupština kluba',
        CONCAT('Poštovani članovi i roditelji,\n\nredovna godišnja skupština NK Primjer održat će se u subotu 12. prosinca u 11 sati ',
               'u klupskim prostorijama. Na dnevnom redu su izvješće o radu, financijsko izvješće i plan za proljeće.\n\n',
               'Predsjednik kluba'),
        'club', NULL, NULL, 1, 1, 1, 1, 0, NULL, 1);
    SET myid = (SELECT MAX(`AnnouncementID`) FROM `ClubAnnouncements` WHERE `ClubID` = @da_club);
    UPDATE `ClubAnnouncements` SET `SentAt` = NOW() - INTERVAL 3 DAY WHERE `AnnouncementID` = myid;
    UPDATE `Notifications` SET `DateLC` = NOW() - INTERVAL 3 DAY WHERE `Type` = 'announcement' AND `RefID` = myid;

    CALL `ClubAnnouncementCreate`(@da_taj, @da_club, 'Roditeljski sastanak U11',
        CONCAT('Dragi roditelji,\n\nu ponedjeljak nakon treninga (18:30) održat ćemo kratki roditeljski sastanak u svlačionici. ',
               'Razgovarat ćemo o zimskim pripremama i turniru u siječnju. Molimo da dođe barem jedan roditelj svakog igrača.\n\n',
               'Tajnica kluba'),
        'groups', NULL, JSON_ARRAY(@da_u11), 1, 0, 0, 0, 1, NULL, 1);
    SET myid = (SELECT MAX(`AnnouncementID`) FROM `ClubAnnouncements` WHERE `ClubID` = @da_club);
    UPDATE `ClubAnnouncements` SET `SentAt` = NOW() - INTERVAL 2 DAY WHERE `AnnouncementID` = myid;
    UPDATE `Notifications` SET `DateLC` = NOW() - INTERVAL 2 DAY WHERE `Type` = 'announcement' AND `RefID` = myid;
    CALL `ClubAnnouncementSeenSet`(@da_ana, myid);

    CALL `ClubAnnouncementCreate`(@da_t2, @da_club, 'Turnir u Poreču',
        'Polazak autobusom u subotu u 7:00 ispred stadiona. Ponesite obje garniture dresova i užinu. Povratak oko 19 sati.',
        'groups', NULL, JSON_ARRAY(@da_u13), 1, 1, 0, 0, 0, NULL, 1);
    SET myid = (SELECT MAX(`AnnouncementID`) FROM `ClubAnnouncements` WHERE `ClubID` = @da_club);
    UPDATE `ClubAnnouncements` SET `SentAt` = NOW() - INTERVAL 1 DAY WHERE `AnnouncementID` = myid;
    UPDATE `Notifications` SET `DateLC` = NOW() - INTERVAL 1 DAY WHERE `Type` = 'announcement' AND `RefID` = myid;
    CALL `ClubAnnouncementCorrect`(@da_t2, myid, 'Turnir u Poreču',
        'Polazak autobusom u subotu u 6:30 (ne u 7:00) ispred stadiona. Ponesite obje garniture dresova i užinu. Povratak oko 19 sati.');

    CALL `ClubAnnouncementCreate`(@da_taj, @da_club, 'Trening u subotu',
        'U subotu nema treninga U9, igralište je zauzeto.', 'groups', NULL, JSON_ARRAY(@da_u9), 1, 0, 0, 0, 0, NULL, 1);
    SET myid = (SELECT MAX(`AnnouncementID`) FROM `ClubAnnouncements` WHERE `ClubID` = @da_club);
    CALL `ClubAnnouncementWithdraw`(@da_taj, myid, 'Pogrešan datum: trening se održava.');
END $$
DELIMITER ;
CALL `DemoAnnouncementsSeed`();
DROP PROCEDURE IF EXISTS `DemoAnnouncementsSeed`;
