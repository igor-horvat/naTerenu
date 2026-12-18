USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportRequest`;
DELIMITER $$
CREATE PROCEDURE `ClubExportRequest`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _WithSensitive TINYINT
)
MyProc:BEGIN
    -- "IZVEZITE PODATKE KLUBA" (task 26; PLAN §3.1 "the club gets a full export", srv Postavke kluba > Izvoz): THE PRESIDENT asks for
    -- one ZIP of the club's records (CSV, Excel and PDF); the jobs worker builds it and the president gets the alert
    -- `club_export_ready`. Allowed in every status but requested -- also in a PAUSED or CLOSED club: taking the club's data out is
    -- not a write of the club's data (no ClubWriteCheck), and a closed club's board keeps reading it.
    -- _WithSensitive 1 puts the medical dates, the criminal-record checks / bans and the sensitive-data log in: the president only
    -- (PLAN §2.1), and the build logs the look ('export'). One export at a time per club (118002).
    -- Codes: 117001 not a club of yours | 118001 not the president | 118002 one is being made | 118005.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubExportRequest: ', IFNULL(@myerr, '')), 100));
        SELECT 118005 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 OR mystatus = 'requested' THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 118001 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    -- the club's row first: two requests at once queue up here, the second sees the first's row
    SELECT c.`ClubID` INTO myid FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
    IF EXISTS (SELECT 1 FROM `ClubExports` x WHERE x.`ClubID` = _ClubID AND x.`Status` IN ('queued', 'running')) THEN
        ROLLBACK;
        SELECT 118002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubExportQueue`(_ClubID, _UserID, 'export', _WithSensitive, myid);
    COMMIT;
    SELECT 'export' AS _set, x.`ExportID`, x.`ClubID`, x.`Kind`, x.`WithSensitive`, x.`Status`, x.`RequestedAt`
        FROM `ClubExports` x WHERE x.`ExportID` = myid;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
