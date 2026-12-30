-- Seed data for a fresh naTerenu database.
--
-- Applied by bin/createTablesInDB.sh after every file in mysql/tables/. Only the
-- reference tables live here; AppConfig carries its own INSERTs inside its table
-- file, because those rows are part of the schema's meaning rather than sample data.
--
-- Hand-written rather than dumped from a working database, and it contains no
-- accounts: sign up through the API. The demo data (two clubs, their people,
-- parents with children) is bin/seedDemo.sh, for the code profile only.

USE `naTerenu`;

SET FOREIGN_KEY_CHECKS = 0;

-- Themes. 0=System is the default (Users.ThemeID / UserSettings.ThemeID default 0).
INSERT INTO `Themes` (`ThemeID`, `ThemeName`) VALUES
    (0, 'System'),
    (1, 'Dark'),
    (2, 'Light')
ON DUPLICATE KEY UPDATE `ThemeName` = VALUES(`ThemeName`);

-- Languages: the APPS' numbering, ported from weAndMe (its LANG_MAP / LANG_CODE_MAP write
-- and read 1 = EN ... 5 = HR ... 8 = PO): never renumber either side alone -- every
-- server-side lookup by LangID (announcement language, LangISO at login, a mail's
-- language) would read the wrong language. ACTIVE (PLAN §5.1): Croatian (the default:
-- Users.LangID / UserSettings.LangID 5) and English. LanguagesGet lists only active rows and the settings DTOs accept only them. Mails
-- go out in Croatian and English only (mailChrome.ts: 5 -> hr, any other -> en).
INSERT INTO `Languages` (`LangID`, `LangISO`, `LangName`, `Active`) VALUES
    (1, 'EN', 'English',   1),
    (2, 'DE', 'Deutsch',   0),
    (3, 'ES', 'Español',   0),
    (4, 'FR', 'Français',  0),
    (5, 'HR', 'Hrvatski',  1),
    (6, 'HU', 'Magyar',    0),
    (7, 'IT', 'Italiano',  0),
    (8, 'PO', 'Polski',    0)
ON DUPLICATE KEY UPDATE `LangISO` = VALUES(`LangISO`), `LangName` = VALUES(`LangName`), `Active` = VALUES(`Active`);

-- Schema version. The highest MUST match mysql/currentDBversion.txt: this is where a
-- database built from tables/ lands, and the transform chain guards on these rows. One
-- row per version, 1 to N, the same rows a database migrated up from 1 holds (the
-- console's database screen lists a transform whose row is missing as not applied).
-- Add the new number when a task adds a transform (mysql/transform/README.md);
-- bin/tagVersion.sh checks the form (task 31, eventDrawMe's form, the same in every app).
INSERT INTO `VersionDB` (`Version`) VALUES (1), (2), (3), (4), (5), (6), (7), (8), (9), (10), (11), (12), (13), (14), (15), (16), (17), (18), (19), (20), (21), (22), (23), (24), (25), (26), (27), (28), (29), (30), (31), (32), (33), (34);

-- Client version floor, read by GET /check/version alongside AppConfig.
INSERT INTO `VersionAPP` (`Version`, `ExpireDate`) VALUES ('0.0.1', '2099-12-31 00:00:00');

SET FOREIGN_KEY_CHECKS = 1;
