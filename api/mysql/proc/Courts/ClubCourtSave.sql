USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtSave`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtSave`(
    IN _UserID     INT UNSIGNED,
    IN _ClubID     INT UNSIGNED,
    IN _PlaceID    INT UNSIGNED,       -- 0 = a new court
    IN _Name       VARCHAR(100),
    IN _Address    VARCHAR(200),
    IN _Surface    VARCHAR(12),        -- '' | clay | hard | grass | artificial | carpet | other
    IN _Indoor     TINYINT UNSIGNED,
    IN _Lights     TINYINT UNSIGNED,
    IN _Bookable   TINYINT UNSIGNED,
    IN _Active     TINYINT UNSIGNED,
    IN _SectionIDs JSON                -- the sports it serves: [3, 4], the club's active sections ([] = none named)
)
MyProc:BEGIN
    -- A COURT OF THE CLUB (PLAN §4.18 step 1; task 70): a place of kind 'court' (Places), with its surface, indoor or outdoor,
    -- lights, whether it can be booked, and the sections it serves. THE PRESIDENT OR THE SECRETARY, with the feature 'courts'
    -- on. Switched off, never deleted (a booking keeps its court). ClubPlaceSave never touches a court.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118076 no name | 118075 the surface or a section
    --        | 118051 no such court of this club | 117028 that name is there.
    -- Sets: court { PlaceID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(100) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 100);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_PlaceID, 0);
    DECLARE myn INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCourtSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myname) < 1 THEN
        SELECT 118076 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Surface, '') NOT IN ('', 'clay', 'hard', 'grass', 'artificial', 'carpet', 'other')
       OR (_SectionIDs IS NOT NULL AND JSON_TYPE(_SectionIDs) <> 'ARRAY') OR IFNULL(JSON_LENGTH(_SectionIDs), 0) > 20 THEN
        SELECT 118075 AS exit_code; LEAVE MyProc;
    END IF;
    IF _SectionIDs IS NOT NULL THEN
        SELECT COUNT(*) INTO myn FROM JSON_TABLE(_SectionIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$' NULL ON ERROR)) j
            LEFT JOIN `Sections` s ON s.`SectionID` = j.`id` AND s.`ClubID` = _ClubID AND s.`Active` = 1
            WHERE s.`SectionID` IS NULL;
        IF myn > 0 THEN
            SELECT 118075 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF myid > 0 AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myid AND p.`ClubID` = _ClubID AND p.`Kind` = 'court') THEN
        SELECT 118051 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Name` = myname AND p.`PlaceID` <> myid) THEN
        SELECT 117028 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myid = 0 THEN
        INSERT INTO `Places` (`ClubID`, `Name`, `Address`, `Kind`, `Active`, `Surface`, `Indoor`, `Lights`, `Bookable`)
            VALUES (_ClubID, myname, LEFT(TRIM(IFNULL(_Address, '')), 200), 'court', IF(IFNULL(_Active, 1) = 0, 0, 1),
                    IFNULL(_Surface, ''), IF(IFNULL(_Indoor, 0) = 1, 1, 0), IF(IFNULL(_Lights, 0) = 1, 1, 0), IF(IFNULL(_Bookable, 1) = 0, 0, 1));
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `Places` SET `Name` = myname, `Address` = LEFT(TRIM(IFNULL(_Address, '')), 200), `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1),
                `Surface` = IFNULL(_Surface, ''), `Indoor` = IF(IFNULL(_Indoor, 0) = 1, 1, 0), `Lights` = IF(IFNULL(_Lights, 0) = 1, 1, 0),
                `Bookable` = IF(IFNULL(_Bookable, 1) = 0, 0, 1)
            WHERE `PlaceID` = myid AND `ClubID` = _ClubID;
    END IF;
    IF _SectionIDs IS NOT NULL THEN
        DELETE FROM `CourtSections` WHERE `PlaceID` = myid;
        INSERT IGNORE INTO `CourtSections` (`PlaceID`, `SectionID`)
            SELECT myid, j.`id` FROM JSON_TABLE(_SectionIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    END IF;
    COMMIT;
    SELECT 'court' AS _set, myid AS `PlaceID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
