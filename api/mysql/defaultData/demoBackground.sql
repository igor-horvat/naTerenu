-- Na Terenu DEMO DATA, part 15: THE COACH REGISTER AND CRIMINAL-RECORD CERTIFICATES of "NK Primjer" (task 21; PLAN §4.12,
-- §4.13, §5.8). The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoMedical.sql -- also into a database that already
-- holds the demo data of an earlier task. Idempotent: it acts only while the demo club has no coach profile. DAYS COUNT FROM
-- THE DAY IT RUNS. Written THROUGH THE REAL PROCEDURES (CoachProfileSave, CoachProposalCreate, BackgroundPersonAdd,
-- BackgroundCheckSave, BackgroundList), so the log rows are what the API would have written (their App is '': no session):
--   * TOMISLAV TRENERIĆ (trener1: U9 and U11): level 1, in the Registar stručnih kadrova, no pedagogical competences, no
--     mentor -- ALONE ON U9 (under-11s): the level-1 warning; a contract since 1.9.2024; his posebno uvjerenje issued 345
--     days ago, so the next check is DUE in about 20 days;
--   * TINA JURIĆ (trener2: U13, assistant in U11): level 3, pedagogical competences, the register NOT ENTERED (a warning), her
--     licence runs out in 45 days (a warning), NO CHECK (a warning); she PROPOSED her register number (open, for the
--     secretary to accept);
--   * IVAN HORVAT (Luka's father) drives the U11 team to away matches: the president ADDED him as a driver; his check is
--     REQUESTED (his consent and the request on file, not issued yet);
--   * the president opened Posebna uvjerenja once (the log's first background row).
-- The secretary does NOT see the certificates (the club's switch is off: she gets "nije pronađeno"); the president does.
-- No ban: a ban takes a coach out of the demo's groups (bin/e2eTask21.sh shows one on a club of its own).
SET @db_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @db_new  = IF(@db_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `CoachProfiles` p WHERE p.`ClubID` = @db_club), 1, 0);
SET @db_pres = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @db_taj  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @db_t1   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test');
SET @db_t2   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener2@naterenu.test');
SET @db_ivan = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.horvat@naterenu.test');
SET @db_today = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));

DROP PROCEDURE IF EXISTS `DemoBackgroundSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoBackgroundSeed`()
MyProc:BEGIN
    IF @db_new <> 1 OR @db_pres IS NULL OR @db_t1 IS NULL OR @db_t2 IS NULL THEN
        LEAVE MyProc;
    END IF;
    -- the coach register
    CALL `CoachProfileSave`(@db_pres, @db_club, @db_t1, JSON_OBJECT('Level', 1, 'InRegister', TRUE, 'RegisterNumber', 'RSK-2024-0117',
        'Pedagogical', FALSE, 'LicenceNumber', 'HNS-C-1201', 'LicenceValidUntil', DATE_FORMAT(@db_today + INTERVAL 400 DAY, '%Y-%m-%d'),
        'TrainingHours', 12, 'TrainingFrom', '2024-09-01', 'HasContract', TRUE, 'ContractFrom', '2024-09-01', 'BirthDate', '1988-03-12'));
    CALL `CoachProfileSave`(@db_taj, @db_club, @db_t2, JSON_OBJECT('Level', 3, 'Pedagogical', TRUE, 'LicenceNumber', 'HNS-B-0457',
        'LicenceValidUntil', DATE_FORMAT(@db_today + INTERVAL 45 DAY, '%Y-%m-%d'), 'TrainingHours', 26, 'TrainingFrom', '2024-01-15',
        'HasContract', FALSE, 'BirthDate', '1991-10-02'));
    CALL `CoachProposalCreate`(@db_t2, @db_club, JSON_OBJECT('InRegister', TRUE, 'RegisterNumber', 'RSK-2023-0457'));
    -- criminal-record certificates: Tomislav's issued 345 days ago (due again soon); Ivan Horvat added as a driver, requested
    CALL `BackgroundCheckSave`(@db_pres, @db_club, 0, @db_t1, @db_today - INTERVAL 360 DAY, @db_today - INTERVAL 358 DAY,
        @db_today - INTERVAL 345 DAY, 1, NULL, '');
    IF @db_ivan IS NOT NULL THEN
        CALL `BackgroundPersonAdd`(@db_pres, @db_club, @db_ivan, 'driver');
        CALL `BackgroundCheckSave`(@db_pres, @db_club, 0, @db_ivan, @db_today - INTERVAL 5 DAY, @db_today - INTERVAL 4 DAY, NULL, 0, NULL, '');
    END IF;
    -- the president's first look at the list
    CALL `BackgroundList`(@db_pres, @db_club, '');
END $$
DELIMITER ;
CALL `DemoBackgroundSeed`();
DROP PROCEDURE IF EXISTS `DemoBackgroundSeed`;
