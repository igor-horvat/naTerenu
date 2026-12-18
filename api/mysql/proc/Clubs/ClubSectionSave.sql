USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSectionSave`;
DELIMITER $$
CREATE PROCEDURE `ClubSectionSave`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _SectionID     INT UNSIGNED,      -- 0 = a new one
    IN _Sport         VARCHAR(60),
    IN _MedicalMonths TINYINT UNSIGNED,  -- 12 or 24, or shorter (1..24)
    IN _Active        TINYINT UNSIGNED
)
MyProc:BEGIN
    -- A SPORT of the club (a section; PLAN §3.1 steps 4 and 6, §4.11) with its MEDICAL
    -- INTERVAL: how many months a medical certificate holds in that sport -- 12 or 24, or
    -- shorter. THE PRESIDENT OR THE SECRETARY. A section is switched off, never deleted (groups
    -- point at it).
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117006 no name, or months
    --        outside 1..24 | 117019 no such section of this club | 117028 that sport is there.
    -- Sets: section { SectionID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mysport VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_Sport, '')), 60);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_SectionID, 0);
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
    IF mysport = '' OR IFNULL(_MedicalMonths, 0) < 1 OR _MedicalMonths > 24 THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 AND NOT EXISTS (SELECT 1 FROM `Sections` s WHERE s.`SectionID` = myid AND s.`ClubID` = _ClubID) THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Sections` s WHERE s.`ClubID` = _ClubID AND s.`Sport` = mysport AND s.`SectionID` <> myid) THEN
        SELECT 117028 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid = 0 THEN
        INSERT INTO `Sections` (`ClubID`, `Sport`, `MedicalMonths`, `Active`)
            VALUES (_ClubID, mysport, _MedicalMonths, IF(IFNULL(_Active, 1) = 0, 0, 1));
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `Sections` SET `Sport` = mysport, `MedicalMonths` = _MedicalMonths, `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1)
            WHERE `SectionID` = myid AND `ClubID` = _ClubID;
    END IF;
    SELECT 'section' AS _set, myid AS `SectionID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
