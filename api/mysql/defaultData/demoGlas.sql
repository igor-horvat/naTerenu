-- Na Terenu DEMO DATA, part 18: GLAS KLUBA, FIRST STEP of "NK Primjer" -- polls and the register of decisions (task 24; PLAN §4.15).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoBooks.sql -- also into a database that already holds the demo data of
-- an earlier task. Idempotent: it acts only while the demo club has no poll and no decision. Written THROUGH THE REAL PROCEDURES
-- (ClubPollCreate / PollAnswerSet / PollClose / ClubDecisionCreate), so the recipients (one per account), the alerts, the tallies
-- and the numbers are what the API would have made; only the poll's days are moved back afterwards (a demo needs a past).
--   POLLS (every one "Anketa: savjetodavno, nije odluka kluba"):
--   1. the SECRETARY to the club's parents and players, NAMED, results after closing: "Koji dan za godišnju skupštinu?" -- answered by
--      Luka's mother and father, Ema and Filip's mother (ONCE, for both children), Nika's mother and Dino himself, then CLOSED: its
--      results show to everybody asked; it advised decision 3/2026;
--   2. the PRESIDENT to the club, ANONYMOUS, results after answering: "Jeste li zadovoljni terminima treninga?" -- OPEN; Ema's mother
--      has answered (the database keeps no link to her choice), Luka's mother has not: it waits on her Početna;
--   3. the U11 COACH (trener2) to U11's parents, NAMED, several answers: "Boja novih trening-majica?" -- OPEN, nobody has answered.
--   THE REGISTER OF DECISIONS (fixed days of 2026, entered in their order):
--   1/2026 Predsjednik, the board only: "Nabava opreme za sezonu 2026./2027." (2.10.);
--   2/2026 Upravni odbor, all members: "Visina članarine od 1. siječnja 2027." (20.10.) -- ZAMIJENJENA ODLUKOM 4/2026;
--   3/2026 Upravni odbor, all members: "Saziv redovne godišnje skupštine" (9.11.; advised by poll 1);
--   4/2026 Upravni odbor, all members: "Ispravak odluke 2/2026 o visini članarine" (9.11.; a correction: names 2/2026).
--   No scan is attached (a file needs the API: "Dodajte sken" in the console).
SET @dg_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dg_new  = IF(@dg_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Polls` p WHERE p.`ClubID` = @dg_club)
                  AND NOT EXISTS (SELECT 1 FROM `Decisions` d WHERE d.`ClubID` = @dg_club), 1, 0);
SET @dg_pres = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @dg_taj  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @dg_t2   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener2@naterenu.test');
SET @dg_ana  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test');
SET @dg_ivan = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.horvat@naterenu.test');
SET @dg_kov  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.kovac@naterenu.test');
SET @dg_bab  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.babic@naterenu.test');
SET @dg_dino = (SELECT `UserID` FROM `Users` WHERE `Email` = 'dino.maric@naterenu.test');
SET @dg_u11  = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @dg_club AND g.`Name` = 'U11' AND g.`Active` = 1 LIMIT 1);

DROP PROCEDURE IF EXISTS `DemoGlasSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoGlasSeed`()
MyProc:BEGIN
    DECLARE myp1, myp2, myp3, myd2 INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    IF @dg_new <> 1 OR @dg_u11 IS NULL OR @dg_taj IS NULL THEN
        LEAVE MyProc;
    END IF;

    -- 1. the secretary's named poll about the assembly's day, answered, then closed
    CALL `ClubPollCreate`(@dg_taj, @dg_club, 'Koji dan vam odgovara za godišnju skupštinu kluba?',
        JSON_ARRAY('Subota, 12. prosinca u 11 sati', 'Nedjelja, 13. prosinca u 11 sati', 'Subota, 19. prosinca u 11 sati'),
        0, 0, 'closed', UTC_TIMESTAMP() + INTERVAL 2 DAY, 'club', NULL, NULL, 1, 1, 0, 0, 1);
    SET myp1 = (SELECT MAX(`PollID`) FROM `Polls` WHERE `ClubID` = @dg_club);
    CALL `PollAnswerSet`(@dg_ana,  myp1, JSON_ARRAY((SELECT `OptionID` FROM `PollOptions` WHERE `PollID` = myp1 AND `Sort` = 1)));
    CALL `PollAnswerSet`(@dg_ivan, myp1, JSON_ARRAY((SELECT `OptionID` FROM `PollOptions` WHERE `PollID` = myp1 AND `Sort` = 1)));
    CALL `PollAnswerSet`(@dg_kov,  myp1, JSON_ARRAY((SELECT `OptionID` FROM `PollOptions` WHERE `PollID` = myp1 AND `Sort` = 2)));
    CALL `PollAnswerSet`(@dg_bab,  myp1, JSON_ARRAY((SELECT `OptionID` FROM `PollOptions` WHERE `PollID` = myp1 AND `Sort` = 1)));
    CALL `PollAnswerSet`(@dg_dino, myp1, JSON_ARRAY((SELECT `OptionID` FROM `PollOptions` WHERE `PollID` = myp1 AND `Sort` = 3)));
    CALL `PollClose`(@dg_taj, myp1);
    UPDATE `Polls` SET `CreatedAt` = UTC_TIMESTAMP() - INTERVAL 10 DAY, `ClosedAt` = UTC_TIMESTAMP() - INTERVAL 4 DAY WHERE `PollID` = myp1;
    UPDATE `PollRecipients` SET `AnsweredAt` = UTC_TIMESTAMP() - INTERVAL 8 DAY WHERE `PollID` = myp1 AND `AnsweredAt` IS NOT NULL;
    UPDATE `Notifications` SET `DateLC` = NOW() - INTERVAL 10 DAY WHERE `Type` = 'poll' AND `RefID` = myp1;

    -- 2. the president's anonymous poll, open: Ema's mother answered, Luka's mother has not
    CALL `ClubPollCreate`(@dg_pres, @dg_club, 'Jeste li zadovoljni terminima treninga ove sezone?',
        JSON_ARRAY('Da, termini odgovaraju', 'Djelomično', 'Ne, trebalo bi ih promijeniti'),
        0, 1, 'answered', UTC_TIMESTAMP() + INTERVAL 6 DAY, 'club', NULL, NULL, 1, 1, 0, 0, 1);
    SET myp2 = (SELECT MAX(`PollID`) FROM `Polls` WHERE `ClubID` = @dg_club);
    CALL `PollAnswerSet`(@dg_kov, myp2, JSON_ARRAY((SELECT `OptionID` FROM `PollOptions` WHERE `PollID` = myp2 AND `Sort` = 2)));
    UPDATE `Polls` SET `CreatedAt` = UTC_TIMESTAMP() - INTERVAL 1 DAY WHERE `PollID` = myp2;
    UPDATE `Notifications` SET `DateLC` = NOW() - INTERVAL 1 DAY WHERE `Type` = 'poll' AND `RefID` = myp2;

    -- 3. the U11 coach's named poll, several answers, open, nobody yet
    CALL `ClubPollCreate`(@dg_t2, @dg_club, 'Koja boja novih trening-majica za U11?',
        JSON_ARRAY('Plava', 'Zelena', 'Crna'),
        1, 0, 'answered', UTC_TIMESTAMP() + INTERVAL 4 DAY, 'groups', NULL, JSON_ARRAY(@dg_u11), 1, 0, 0, 0, 1);
    SET myp3 = (SELECT MAX(`PollID`) FROM `Polls` WHERE `ClubID` = @dg_club);

    -- the register, entered in the order of the days: 1/2026 .. 4/2026, the fourth correcting the second
    CALL `ClubDecisionCreate`(@dg_pres, @dg_club, 'president', '2026-10-02', '', 'Nabava opreme za sezonu 2026./2027.',
        CONCAT('Odobrava se nabava 20 lopti, 40 čunjeva i dva prijenosna gola za mlađe kategorije, do ukupnog iznosa od 1.200,00 €.\n',
               'Nabavu provodi blagajnik uz tri prikupljene ponude.'),
        'board', 0, 0, '', NULL, 1);
    CALL `ClubDecisionCreate`(@dg_taj, @dg_club, 'board', '2026-10-20', '3. sjednica Upravnog odbora', 'Visina članarine od 1. siječnja 2027.',
        CONCAT('1. Mjesečna trenarina za sve kategorije od 1. siječnja 2027. iznosi 35,00 €.\n',
               '2. Za drugo i svako sljedeće dijete iz iste obitelji trenarina se umanjuje za 20 %.'),
        'members', 0, 0, '', NULL, 1);
    SET myd2 = (SELECT MAX(`DecisionID`) FROM `Decisions` WHERE `ClubID` = @dg_club);
    CALL `ClubDecisionCreate`(@dg_taj, @dg_club, 'board', '2026-11-09', '4. sjednica Upravnog odbora', 'Saziv redovne godišnje skupštine',
        CONCAT('1. Redovna godišnja skupština NK Primjer saziva se za subotu, 12. prosinca 2026. u 11 sati, u klupskim prostorijama.\n',
               '2. Dnevni red: izvješće o radu, financijsko izvješće za 2026., plan rada i financijski plan za 2027.\n',
               '3. Poziv s dnevnim redom i materijalima dostavlja se članovima najkasnije osam dana prije skupštine.'),
        'members', myp1, 0, '', NULL, 1);
    CALL `ClubDecisionCreate`(@dg_taj, @dg_club, 'board', '2026-11-09', '4. sjednica Upravnog odbora', 'Ispravak odluke 2/2026 o visini članarine',
        CONCAT('1. Mjesečna trenarina za sve kategorije od 1. siječnja 2027. iznosi 30,00 € (ne 35,00 €, kako je pogrešno navedeno u odluci 2/2026).\n',
               '2. Za drugo i svako sljedeće dijete iz iste obitelji trenarina se umanjuje za 20 %.'),
        'members', 0, myd2, 'correction', NULL, 1);
END $$
DELIMITER ;
CALL `DemoGlasSeed`();
DROP PROCEDURE IF EXISTS `DemoGlasSeed`;
