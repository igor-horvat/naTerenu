USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPlaceSave`;
DELIMITER $$
CREATE PROCEDURE `ClubPlaceSave`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _PlaceID INT UNSIGNED,          -- 0 = a new one
    IN _Name    VARCHAR(100),
    IN _Address VARCHAR(200),
    IN _Kind    VARCHAR(10),           -- field | hall | other
    IN _Active  TINYINT UNSIGNED
)
MyProc:BEGIN
    -- A PLACE of the club (PLAN §3.1, §6): a field, a hall, or another place it trains or
    -- plays at. THE PRESIDENT OR THE SECRETARY. Switched off, never deleted.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117006 no name or an unknown
    --        kind | 117019 no such place of this club | 117028 that name is there.
    -- Sets: place { PlaceID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(100) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 100);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_PlaceID, 0);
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
    IF myname = '' OR IFNULL(_Kind, '') NOT IN ('field', 'hall', 'other') THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    -- a court (task 70) is kept on Tereni (ClubCourtSave): never here
    IF myid > 0 AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myid AND p.`ClubID` = _ClubID AND p.`Kind` <> 'court') THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Name` = myname AND p.`PlaceID` <> myid) THEN
        SELECT 117028 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid = 0 THEN
        INSERT INTO `Places` (`ClubID`, `Name`, `Address`, `Kind`, `Active`)
            VALUES (_ClubID, myname, LEFT(TRIM(IFNULL(_Address, '')), 200), _Kind, IF(IFNULL(_Active, 1) = 0, 0, 1));
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `Places` SET `Name` = myname, `Address` = LEFT(TRIM(IFNULL(_Address, '')), 200), `Kind` = _Kind,
                `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1)
            WHERE `PlaceID` = myid AND `ClubID` = _ClubID;
    END IF;
    SELECT 'place' AS _set, myid AS `PlaceID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
