USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSeasonSave`;
DELIMITER $$
CREATE PROCEDURE `ClubSeasonSave`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _SeasonID  INT UNSIGNED,      -- 0 = a new one
    IN _Name      VARCHAR(20),       -- '2026/27'
    IN _StartDate DATE,
    IN _EndDate   DATE,
    IN _IsCurrent TINYINT UNSIGNED   -- 1 = make it THE current season (the others stop being it)
)
MyProc:BEGIN
    -- A SEASON of the club (PLAN §4.1 step 1, §6): THE PRESIDENT OR THE SECRETARY. A club has ONE
    -- current season: making a season current takes it from the others; the first season of a
    -- club is current by itself; the current one stops being it only when another becomes it.
    -- This makes an EMPTY season (a new club's first). "Nova sezona" -- the copy of last season's
    -- groups, with its members -- is ClubSeasonNew.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117010 | 117019 no such season of this club
    --        | 117506 no name, or the end is not after the start | 117507 that name is there.
    -- Sets: season { SeasonID, IsCurrent }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(20) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 20);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_SeasonID, 0);
    DECLARE mycurrent TINYINT UNSIGNED DEFAULT IF(IFNULL(_IsCurrent, 0) = 1, 1, 0);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubSeasonSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myname = '' OR _StartDate IS NULL OR _EndDate IS NULL OR _EndDate <= _StartDate THEN
        SELECT 117506 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 AND NOT EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`SeasonID` = myid AND s.`ClubID` = _ClubID) THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`Name` = myname AND s.`SeasonID` <> myid) THEN
        SELECT 117507 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    -- The first season is current; the current one stays current unless another takes it.
    IF NOT EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1 AND s.`SeasonID` <> myid) THEN
        SET mycurrent = 1;
    END IF;
    IF myid = 0 THEN
        INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (_ClubID, myname, _StartDate, _EndDate, 0);
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `Seasons` SET `Name` = myname, `StartDate` = _StartDate, `EndDate` = _EndDate WHERE `SeasonID` = myid AND `ClubID` = _ClubID;
    END IF;
    IF mycurrent = 1 THEN
        UPDATE `Seasons` SET `IsCurrent` = IF(`SeasonID` = myid, 1, 0) WHERE `ClubID` = _ClubID;
    END IF;
    COMMIT;
    SELECT 'season' AS _set, myid AS `SeasonID`, (SELECT s.`IsCurrent` FROM `Seasons` s WHERE s.`SeasonID` = myid) AS `IsCurrent`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
