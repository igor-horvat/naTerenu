USE `naTerenu`;
-- Na Terenu DEMO DATA, task 74 -- TK PRIMJER'S TOURNAMENT (the code profile only; loaded by bin/seedDemo.sh after demoLadder.sql).
-- PLAN §4.21. "Zimski klupski turnir" on the first Saturday at least 9 days ahead and the Sunday after (so the specs' and the e2e
-- run's own tournaments, on the next Saturday, never meet its courts), published, with two events:
--   "Muški singl"    a knockout, entries closed, DRAWN: Ivan Forić (seed 1) and Marko Bekić (seed 2, both from the ladder "Seniori -
--                    singl"), Petar Gemić, Boris Lobić (igrac.tk@) -- the draw is makeDraw('knockout', the four in entry order, seed 74):
--                    Ivan - Boris and Petar - Marko; both on Teren 3 on the Saturday, at 09:00 and 10:30; the coach entered
--                    Petar - Marko 3:6 4:6 from the court side, so the final waits for Ivan or Boris. Boris enters his own result
--                    on the phone (Moje › ☰ › Turniri).
--   "Juniori do 12"  a round robin, born 2014 or later, the entry fee 5,00 EUR, OPEN: the mother (mama.servic@) enters Mia.
-- THROUGH THE REAL PROCS: the president makes them (TournamentSave, TournamentEventSave), enters the four (TournamentEnter as the
-- board), seeds from the ladder (TournamentSeedsSet), closes the entries, saves the draw (TournamentDrawSave), puts the first round on
-- the court (TournamentMatchSchedule); the coach enters the result (TournamentResultEnter: a referee's, confirmed at once). Boris gets
-- the alerts a player gets. Runs once: only when TK Primjer exists, has its ladder and no tournament. All @naterenu.test.
SET @tt_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer');
SET @tt_ok = (@tt_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Tournaments` WHERE `ClubID` = @tt_club)
              AND EXISTS (SELECT 1 FROM `Ladders` WHERE `ClubID` = @tt_club AND `Name` = 'Seniori - singl'));
SET @tt_pres  = IF(@tt_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.tk@naterenu.test'), 0);
SET @tt_coach = IF(@tt_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener.tk@naterenu.test'), 0);
SET @tt_section = (SELECT `SectionID` FROM `Sections` WHERE `ClubID` = @tt_club AND `Sport` = 'Tenis');
SET @tt_ladder  = (SELECT `LadderID` FROM `Ladders` WHERE `ClubID` = @tt_club AND `Name` = 'Seniori - singl' ORDER BY `LadderID` LIMIT 1);
SET @tt_court   = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @tt_club AND `Kind` = 'court' AND `Name` = 'Teren 3');

DROP PROCEDURE IF EXISTS `DemoTournamentSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoTournamentSeed`()
MyProc:BEGIN
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mysat DATE DEFAULT NULL;
    DECLARE mytour, mysingles, myivan, mymarko, mypetar, myboris, mym1, mym2 INT UNSIGNED DEFAULT NULL;
    IF IFNULL(@tt_ok, 0) <> 1 OR @tt_section IS NULL OR IFNULL(@tt_pres, 0) = 0 OR IFNULL(@tt_coach, 0) = 0 OR @tt_court IS NULL THEN
        LEAVE MyProc;
    END IF;
    -- the first Saturday (WEEKDAY 5) at least 9 days ahead
    SET mysat = mytoday + INTERVAL ((5 - WEEKDAY(mytoday) + 7) MOD 7) DAY;
    WHILE mysat < mytoday + INTERVAL 9 DAY DO
        SET mysat = mysat + INTERVAL 7 DAY;
    END WHILE;
    CALL `TournamentSave`(@tt_pres, @tt_club, 0, @tt_section, 'Zimski klupski turnir', mysat, mysat + INTERVAL 1 DAY, 90,
                          'Klupski turnir za sve članove. Ždrijeb i raspored mečeva su u aplikaciji.', 'published');
    SET mytour = (SELECT MAX(`TournamentID`) FROM `Tournaments` WHERE `ClubID` = @tt_club);
    IF mytour IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `TournamentEventSave`(@tt_pres, mytour, 0, 'Muški singl', 'singles', 'all', NULL, NULL, NULL, 16, mysat - INTERVAL 1 DAY, 0, 'knockout', 0, 0);
    CALL `TournamentEventSave`(@tt_pres, mytour, 0, 'Juniori do 12', 'singles', 'all', NULL, '2014-01-01', NULL, 8, mysat - INTERVAL 1 DAY, 500, 'roundrobin', 0, 0);
    SET mysingles = (SELECT MIN(`TournamentEventID`) FROM `TournamentEvents` WHERE `TournamentID` = mytour AND `Name` = 'Muški singl');
    -- the board enters the four, in this order (the draw's input is the entries in entry order)
    CALL `TournamentEnter`(@tt_pres, mysingles, (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tt_club AND `MemberNo` = 6), 0, '', '');
    CALL `TournamentEnter`(@tt_pres, mysingles, (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tt_club AND `MemberNo` = 7), 0, '', '');
    CALL `TournamentEnter`(@tt_pres, mysingles, (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tt_club AND `MemberNo` = 8), 0, '', '');
    CALL `TournamentEnter`(@tt_pres, mysingles, (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tt_club AND `MemberNo` = 2), 0, '', '');
    SELECT MAX(IF(m.`MemberNo` = 6, e.`EntryID`, NULL)), MAX(IF(m.`MemberNo` = 7, e.`EntryID`, NULL)),
           MAX(IF(m.`MemberNo` = 8, e.`EntryID`, NULL)), MAX(IF(m.`MemberNo` = 2, e.`EntryID`, NULL))
        INTO myivan, mymarko, mypetar, myboris
        FROM `TournamentEntries` e INNER JOIN `ClubMembers` m ON m.`MemberID` = e.`MemberID`
        WHERE e.`TournamentEventID` = mysingles AND e.`Status` = 'entered';
    IF myivan IS NULL OR mymarko IS NULL OR mypetar IS NULL OR myboris IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `TournamentSeedsSet`(@tt_pres, mysingles, NULL, @tt_ladder, 2);
    CALL `TournamentEventStatusSet`(@tt_pres, mysingles, 'closed');
    -- makeDraw('knockout', [Ivan s1, Marko s2, Petar, Boris], {}, 74): seed 1 on line 1, seed 2 on line 4, Boris line 2, Petar line 3
    CALL `TournamentDrawSave`(@tt_pres, mysingles, 'main', 74, 4,
        JSON_ARRAY(JSON_OBJECT('e', myivan, 's', 1), JSON_OBJECT('e', mymarko, 's', 2), JSON_OBJECT('e', mypetar, 's', NULL), JSON_OBJECT('e', myboris, 's', NULL)),
        NULL,
        JSON_ARRAY(JSON_OBJECT('st', 'knockout', 'g', 0, 'r', 1, 's', 1, 'a', myivan, 'b', myboris, 'la', '', 'lb', ''),
                   JSON_OBJECT('st', 'knockout', 'g', 0, 'r', 1, 's', 2, 'a', mypetar, 'b', mymarko, 'la', '', 'lb', '')));
    SELECT MAX(IF(m.`Slot` = 1, m.`MatchID`, NULL)), MAX(IF(m.`Slot` = 2, m.`MatchID`, NULL)) INTO mym1, mym2
        FROM `TournamentMatches` m INNER JOIN `TournamentDraws` d ON d.`DrawID` = m.`DrawID` AND d.`Status` = 'current'
        WHERE m.`TournamentEventID` = mysingles AND m.`Stage` = 'knockout' AND m.`Round` = 1;
    IF mym1 IS NULL OR mym2 IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `TournamentMatchSchedule`(@tt_pres, mym1, @tt_court, TIMESTAMP(mysat, '09:00:00'), 0);
    CALL `TournamentMatchSchedule`(@tt_pres, mym2, @tt_court, TIMESTAMP(mysat, '10:30:00'), 0);
    -- Petar - Marko 3:6 4:6, the coach from the court side
    CALL `TournamentResultEnter`(@tt_coach, mym2, 'sets', '[[3,6],[4,6]]', 0, 0);
    SET @tt_tour = mytour;
    SET @tt_singles = mysingles;
END $$
DELIMITER ;
CALL `DemoTournamentSeed`();
DROP PROCEDURE IF EXISTS `DemoTournamentSeed`;

SELECT IF(@tt_ok AND (SELECT COUNT(*) FROM `TournamentEvents` WHERE `TournamentID` = @tt_tour) = 2
          AND (SELECT COUNT(*) FROM `TournamentMatches` m INNER JOIN `TournamentDraws` d ON d.`DrawID` = m.`DrawID` AND d.`Status` = 'current'
               WHERE m.`TournamentEventID` = @tt_singles) = 3
          AND (SELECT COUNT(*) FROM `CourtBlocks` b INNER JOIN `TournamentMatches` m ON m.`MatchID` = b.`TournamentMatchID`
               WHERE m.`TournamentEventID` = @tt_singles) = 2
          AND (SELECT COUNT(*) FROM `TournamentMatches` WHERE `TournamentEventID` = @tt_singles AND `Round` = 2 AND `Entry2ID` IS NOT NULL) = 1,
          'demo tournament loaded', 'demo tournament NOT loaded: TK Primjer is not there, has no ladder, or has a tournament') AS `Result`;
