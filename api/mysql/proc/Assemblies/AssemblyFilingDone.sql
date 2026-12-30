USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyFilingDone`;
DELIMITER $$
CREATE PROCEDURE `AssemblyFilingDone`(
    IN _UserID   INT UNSIGNED,
    IN _FilingID INT UNSIGNED,
    IN _DoneOn   DATE,                 -- the day it was handed in to the county office; NULL = not done after all
    IN _Note     VARCHAR(300)
)
MyProc:BEGIN
    -- A FILING WITH THE COUNTY OFFICE MARKED DONE (task 82; PLAN §4.27 step 7): the president or the secretary (AssemblyAccess _Enter)
    -- of the session's club, ClubWriteCheck. Anybody else, and no such filing: 118291 (a 403). The day not after today in Zagreb and
    -- not before the session's start (118289). The app sends nothing: this only records that the board did.
    -- Sets: filing { FilingID, DoneOn }.
    DECLARE mysession, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystarts DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT f.`VoteID` INTO mysession FROM `AssemblyFilings` f WHERE f.`FilingID` = _FilingID LIMIT 1;
    IF IFNULL(mysession, 0) = 0 THEN
        SELECT 118291 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyAccess`(_UserID, mysession, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 OR myenter = 0 THEN
        SELECT 118291 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT v.`StartsAt` INTO mystarts FROM `Votes` v WHERE v.`VoteID` = mysession LIMIT 1;
    IF _DoneOn IS NOT NULL AND (_DoneOn > DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'))
                                OR _DoneOn < DATE(CONVERT_TZ(mystarts, 'UTC', 'Europe/Zagreb'))) THEN
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    UPDATE `AssemblyFilings` f SET f.`DoneOn` = _DoneOn, f.`DoneByUserID` = IF(_DoneOn IS NULL, NULL, _UserID),
                                   f.`DoneByName` = IF(_DoneOn IS NULL, '', IFNULL(myname, '')), f.`Note` = LEFT(TRIM(IFNULL(_Note, '')), 300)
        WHERE f.`FilingID` = _FilingID;
    SELECT 'filing' AS _set, _FilingID AS `FilingID`, DATE_FORMAT(_DoneOn, '%Y-%m-%d') AS `DoneOn`, mysession AS `SessionVoteID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
