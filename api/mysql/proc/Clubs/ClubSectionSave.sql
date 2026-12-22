USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSectionSave`;
DELIMITER $$
CREATE PROCEDURE `ClubSectionSave`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _SectionID     INT UNSIGNED,      -- 0 = a new one
    IN _SportID       INT UNSIGNED,      -- the sport of the list (task 69); 0 / NULL = by the name (an older client)
    IN _Sport         VARCHAR(60),       -- the name: Ostalo's typed name; ignored for a sport of the list
    IN _MedicalMonths TINYINT UNSIGNED,  -- 12 or 24, or shorter (1..24); 0 / NULL = the sport's default
    IN _Active        TINYINT UNSIGNED
)
MyProc:BEGIN
    -- A SPORT of the club (a section; PLAN §3.1 steps 4 and 6, §4.11, §4.17) with its MEDICAL INTERVAL: how many months a
    -- medical certificate holds in that sport -- the sport's default (Sports.MedicalMonths, from the Pravilnik's class),
    -- or shorter, or 24. THE PRESIDENT OR THE SECRETARY. A section is switched off, never deleted (groups point at it).
    -- SINCE TASK 69 A SECTION POINTS AT A SPORT OF THE LIST (Sections.SportID) and shows its Croatian name; a sport the
    -- list does not have is Ostalo with the club's own name. A name typed under Ostalo (or sent without a SportID) that IS
    -- a sport of the list (SportOfName's fold: "tenis", "Mali nogomet") becomes that sport. One section per sport and club
    -- (117028): a sport of the list once, Ostalo once per name.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117006 no name, or months outside 1..24 | 117019 no such
    --        section of this club | 117028 that sport is there | 118031 not a sport of the list, or not active (a section
    --        may keep the inactive sport it has) | 118032 Ostalo without its name (2..60).
    -- Sets: section { SectionID, SportID, Sport, MedicalMonths }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_Sport, '')), 60);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_SectionID, 0);
    DECLARE mysport INT UNSIGNED DEFAULT IFNULL(_SportID, 0);
    DECLARE mylisted INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT NULL;
    DECLARE myactive TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydefault TINYINT UNSIGNED DEFAULT 12;
    DECLARE mymonths TINYINT UNSIGNED DEFAULT 0;
    DECLARE myhr VARCHAR(60) DEFAULT '';
    DECLARE myhad INT UNSIGNED DEFAULT 0;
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
    IF myid > 0 THEN
        SELECT s.`SportID` INTO myhad FROM `Sections` s WHERE s.`SectionID` = myid AND s.`ClubID` = _ClubID LIMIT 1;
        IF IFNULL(myhad, 0) = 0 THEN
            SELECT 117019 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    -- Which sport: the one sent, or the name's (else Ostalo); a typed name of the list is that sport.
    IF mysport = 0 THEN
        IF myname = '' THEN
            SELECT 117006 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT sp.`SportID` INTO mysport FROM `Sports` sp WHERE sp.`Code` = 'ostalo' LIMIT 1;
    END IF;
    SELECT sp.`Kind`, sp.`Active`, sp.`MedicalMonths`, sp.`NameHr` INTO mykind, myactive, mydefault, myhr
        FROM `Sports` sp WHERE sp.`SportID` = mysport LIMIT 1;
    IF mykind IS NULL OR (myactive = 0 AND mysport <> IFNULL(myhad, 0)) THEN
        SELECT 118031 AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind = 'other' THEN
        CALL `SportOfName`(myname, mylisted);
        IF mylisted > 0 THEN
            SET mysport = mylisted;
            SELECT sp.`Kind`, sp.`MedicalMonths`, sp.`NameHr` INTO mykind, mydefault, myhr FROM `Sports` sp WHERE sp.`SportID` = mysport;
        ELSEIF CHAR_LENGTH(myname) < 2 THEN
            SELECT 118032 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF mykind <> 'other' THEN
        SET myname = myhr;
    END IF;
    SET mymonths = IF(IFNULL(_MedicalMonths, 0) = 0, mydefault, _MedicalMonths);
    IF mymonths < 1 OR mymonths > 24 THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
               WHERE s.`ClubID` = _ClubID AND s.`SectionID` <> myid
                 AND (s.`Sport` = myname OR (mykind <> 'other' AND s.`SportID` = mysport))) THEN
        SELECT 117028 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid = 0 THEN
        INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`, `Active`)
            VALUES (_ClubID, mysport, myname, mymonths, IF(IFNULL(_Active, 1) = 0, 0, 1));
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `Sections` SET `SportID` = mysport, `Sport` = myname, `MedicalMonths` = mymonths, `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1)
            WHERE `SectionID` = myid AND `ClubID` = _ClubID;
    END IF;
    SELECT 'section' AS _set, myid AS `SectionID`, mysport AS `SportID`, myname AS `Sport`, mymonths AS `MedicalMonths`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
