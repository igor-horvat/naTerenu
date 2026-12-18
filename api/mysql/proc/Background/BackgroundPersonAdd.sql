USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundPersonAdd`;
DELIMITER $$
CREATE PROCEDURE `BackgroundPersonAdd`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _SubjectUserID INT UNSIGNED,
    IN _Kind          VARCHAR(10)      -- volunteer | driver | board | other
)
MyProc:BEGIN
    -- THE PRESIDENT ADDS SOMEBODY TO THE PEOPLE WHO NEED A POSEBNO UVJERENJE (PLAN §4.13 step 1; RESEARCH §4.1 "Concl.": a
    -- volunteer, a driver; task 21): an account the club knows (ClubPeopleFill; 117893 otherwise), once (117910 already on the
    -- list). Holds no criminal-record data (who should be checked, not the result): not in the sensitive-data log; the route
    -- audits it (background.person). Codes: 117001 | 117891 | 117892 | 117401 | 117003 / 117004 | 117893 | 117910 | 117903 the
    -- kind | 117919. Sets: added { BgPersonID, UserID, Kind }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BackgroundPersonAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `BackgroundAccess`(_UserID, _ClubID, mycode, myrole, mypres, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117892 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('volunteer', 'driver', 'board', 'other') THEN
        SELECT 117903 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPeopleFill`(_ClubID);
    IF NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = _SubjectUserID) THEN
        SELECT 117893 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `BackgroundAdded` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = _SubjectUserID AND b.`EndedAt` IS NULL) THEN
        SELECT 117910 AS exit_code; LEAVE MyProc;
    END IF;
    SET mybyname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    INSERT INTO `BackgroundAdded` (`ClubID`, `UserID`, `Kind`, `AddedByUserID`, `AddedByName`) VALUES (_ClubID, _SubjectUserID, _Kind, _UserID, mybyname);
    SET myid = LAST_INSERT_ID();
    COMMIT;
    SELECT 'added' AS _set, myid AS `BgPersonID`, _SubjectUserID AS `UserID`, _Kind AS `Kind`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
