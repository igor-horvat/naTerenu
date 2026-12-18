-- Na Terenu DEMO DATA, part 20: DATA RIGHTS AND THE CLUB'S EXIT (task 26; PLAN §3.1 "When a club leaves", §5.1).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoHome.sql -- also into a database that already holds the demo data of an
-- earlier task. Idempotent. Through the real procedures:
--   * NK PRIMJER'S EXPORT: the president asks for the club's export (no health or criminal-record data), once (while the club has no
--     export). A ZIP needs the API: THE RUNNING API's minute job `club-exports` builds it and the president gets the alert
--     `club_export_ready`; Postavke kluba › Izvoz i zatvaranje (predsjednik@) downloads it for 7 days.
--   * KK PRIMJER ASKS TO CLOSE (the club in setup): its president's request with a reason, once (while the club has no request) --
--     the closing export is queued with it (the API builds it), our admin gets `club_close_asked`, and the club's page in the console
--     (admin@: Klubovi › KK Primjer) shows "Potvrdite zatvaranje" once the export is ready. NOTHING IS CONFIRMED HERE: KK Primjer stays
--     in setup until somebody confirms by hand. (The step-up is the route's, not the proc's: a seed calls the proc directly.)
-- Nothing is erased here: every erase case runs on the demo in a rolled-back transaction (DATA_RIGHTS_DB_SPEC=1 npx jest
-- dataRights.db) and on throw-away accounts through the API (bin/e2eTask26.sh).
SET @dr_nk   = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dr_kk   = (SELECT `ClubID` FROM `Clubs` WHERE `ShortName` = 'KK Primjer' LIMIT 1);
SET @dr_pres = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @dr_kkp  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.kk@naterenu.test');

DROP PROCEDURE IF EXISTS `DemoDataRightsSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoDataRightsSeed`()
MyProc:BEGIN
    IF @dr_nk IS NOT NULL AND @dr_pres IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM `ClubExports` x WHERE x.`ClubID` = @dr_nk) THEN
        CALL `ClubExportRequest`(@dr_pres, @dr_nk, 0);
    END IF;
    IF @dr_kk IS NOT NULL AND @dr_kkp IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM `ClubClosures` k WHERE k.`ClubID` = @dr_kk)
       AND EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = @dr_kk AND r.`UserID` = @dr_kkp AND r.`Role` = 'president' AND r.`Active` = 1) THEN
        CALL `ClubCloseAsk`(@dr_kkp, @dr_kk, 'Košarkaški klub se ne pokreće: igrači su prešli u drugi klub (demo).', 0);
    END IF;
END $$
DELIMITER ;
CALL `DemoDataRightsSeed`();
DROP PROCEDURE IF EXISTS `DemoDataRightsSeed`;
