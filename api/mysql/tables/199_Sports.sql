USE `naTerenu`;

-- THE SPORTS (task 69; PLAN §1.7, §4.11, §4.17, §6): the list a club's section points at (Sections.SportID). A reference table,
-- seeded below; our admin adds a sport and changes its names in the console (Sportovi: AdminSportSave). A sport is switched off,
-- never deleted (sections point at it).
--   Code           the sport's key: THE FOLDED CROATIAN NAME (onboardingRules.ts foldText: "Stolni tenis" -> stolnitenis). The
--                  transform ver20_to_ver21.sql mapped the free-text sections by it; SportOfName finds a typed name by it, by the
--                  folded English name and by Aliases. Never changed once a section points at it.
--   NameHr, NameEn the name in each language (the reader's is shown: the site, Moji klubovi, our admin's Klubovi)
--   Kind           what kind of sport it is -- and so WHAT THE CLUB IS OFFERED (clubRules.ts CLUB_FEATURES, ClubFeaturesFill):
--                    team        football, handball, ... (the plan's matches and lineups, when their task is written)
--                    racket      tennis, padel, ...: courts and booking, court prices, private lessons, the ladder, tournaments
--                                (tasks 70-74)
--                    individual  athletics, swimming, judo, ...
--                    other       "Ostalo": the club types its own name (Sections.Sport); offers nothing of its own
--   MedicalMonths  THE DEFAULT medical interval of the sport (PLAN §4.11; Pravilnik o zdravstvenim pregledima sportaša, NN 27/2026,
--                  čl. 6 st. 3-4: class IA every 24 months, IB-IIIC every 12; a national federation may set a shorter one, st. 6).
--                  A new section is prefilled with it; the club may shorten it (ClubSectionSave: 1-24)
--   MedicalClass   the sport's class in the Pravilnik's Prilog I ("Tablica klasifikacije sportova"), '' = the table does not name it
--   ClassConfirmed 1 = the class was read in the Pravilnik (Prilog I) for this sport; 0 = not named there: the interval is 12 (the
--                  stricter) until somebody confirms it with the sport's federation
--   Aliases        other folded names a typed sport is matched by (',' between): "mali nogomet" is futsal
--   SortOrder      the list's order (a kind's sports together; Ostalo last)
-- The seed: READ IN THE PRAVILNIK on 2026-12-21 (narodne-novine.nn.hr/clanci/sluzbeni/2026_03_27_316.html, Prilog I; published
-- 18.3.2026). None of these sports is in class IA (IA: biljar, bridge, curling, golf, kuglanje, streljaštvo, šah, ...), so every one
-- is 12 months:
--   nogomet IIC, rukomet IIC, košarka IIC, odbojka IB, vaterpolo IIC; tenis IIC, padel IB, stolni tenis IB, badminton IC, squash IC;
--   atletika IIC, plivanje IIC, gimnastika IIIB, judo IIIB, karate IIB.
--   FUTSAL IS NOT NAMED in Prilog I (nor "mali nogomet"): 12 months, the stricter, ClassConfirmed 0.
--   Ostalo: no class (the club's own sport): 12 months, the stricter.
-- Inserted by Code where missing: our admin's later changes to a row are never overwritten by a fresh build or a transform.
CREATE TABLE IF NOT EXISTS `Sports` (
    `SportID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Code`           varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameHr`         varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameEn`         varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`           enum('team','racket','individual','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MedicalMonths`  tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `MedicalClass`   varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClassConfirmed` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Aliases`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SortOrder`      smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Active`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SportID`),
    UNIQUE KEY `UK_Sports_Code` (`Code`),
    UNIQUE KEY `UK_Sports_NameHr` (`NameHr`),
    KEY `IX_Sports_Order` (`Active`, `SortOrder`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SPORTS-SEED-BEGIN
INSERT INTO `Sports` (`Code`, `NameHr`, `NameEn`, `Kind`, `MedicalMonths`, `MedicalClass`, `ClassConfirmed`, `Aliases`, `SortOrder`)
SELECT s.`Code`, s.`NameHr`, s.`NameEn`, s.`Kind`, s.`MedicalMonths`, s.`MedicalClass`, s.`ClassConfirmed`, s.`Aliases`, s.`SortOrder`
FROM (
              SELECT 'nogomet' AS `Code`, 'Nogomet' AS `NameHr`, 'Football' AS `NameEn`, 'team' AS `Kind`, 12 AS `MedicalMonths`, 'IIC' AS `MedicalClass`, 1 AS `ClassConfirmed`, 'soccer' AS `Aliases`, 10 AS `SortOrder`
    UNION ALL SELECT 'futsal', 'Futsal', 'Futsal', 'team', 12, '', 0, 'malinogomet', 20
    UNION ALL SELECT 'rukomet', 'Rukomet', 'Handball', 'team', 12, 'IIC', 1, '', 30
    UNION ALL SELECT 'kosarka', 'Košarka', 'Basketball', 'team', 12, 'IIC', 1, '', 40
    UNION ALL SELECT 'odbojka', 'Odbojka', 'Volleyball', 'team', 12, 'IB', 1, '', 50
    UNION ALL SELECT 'vaterpolo', 'Vaterpolo', 'Water polo', 'team', 12, 'IIC', 1, '', 60
    UNION ALL SELECT 'tenis', 'Tenis', 'Tennis', 'racket', 12, 'IIC', 1, '', 110
    UNION ALL SELECT 'padel', 'Padel', 'Padel', 'racket', 12, 'IB', 1, '', 120
    UNION ALL SELECT 'stolnitenis', 'Stolni tenis', 'Table tennis', 'racket', 12, 'IB', 1, 'pingpong', 130
    UNION ALL SELECT 'badminton', 'Badminton', 'Badminton', 'racket', 12, 'IC', 1, '', 140
    UNION ALL SELECT 'squash', 'Squash', 'Squash', 'racket', 12, 'IC', 1, '', 150
    UNION ALL SELECT 'atletika', 'Atletika', 'Athletics', 'individual', 12, 'IIC', 1, '', 210
    UNION ALL SELECT 'plivanje', 'Plivanje', 'Swimming', 'individual', 12, 'IIC', 1, '', 220
    UNION ALL SELECT 'gimnastika', 'Gimnastika', 'Gymnastics', 'individual', 12, 'IIIB', 1, '', 230
    UNION ALL SELECT 'judo', 'Judo', 'Judo', 'individual', 12, 'IIIB', 1, '', 240
    UNION ALL SELECT 'karate', 'Karate', 'Karate', 'individual', 12, 'IIB', 1, '', 250
    UNION ALL SELECT 'ostalo', 'Ostalo', 'Other', 'other', 12, '', 0, '', 900
) s
WHERE NOT EXISTS (SELECT 1 FROM `Sports` x WHERE x.`Code` = s.`Code` COLLATE utf8mb4_unicode_ci);
-- SPORTS-SEED-END
