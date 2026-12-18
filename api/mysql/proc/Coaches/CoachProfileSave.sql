USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachProfileSave`;
DELIMITER $$
CREATE PROCEDURE `CoachProfileSave`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _CoachUserID INT UNSIGNED,
    IN _Changes     JSON              -- only the keys that change (CoachProfileDto)
)
MyProc:BEGIN
    -- A COACH'S PROFILE WRITTEN (PLAN §4.12 step 1; task 21): THE PRESIDENT OR THE SECRETARY, for a person who holds a coach or
    -- team-manager role in the club (or had a profile). Through CoachProfileApply, the one writer. NOTHING IS BLOCKED BY WHAT
    -- IS ENTERED: the warnings follow (CoachWarningsFill). (Uprava: ClubPlanCheck 2.)
    -- Codes: 117001 | 117909 only the president and the secretary keep the coach register | 117904 not a coach of the club |
    -- 117003 / 117004 | 117401 | 117905 / 117911 / 117912 (CoachProfileApply) | 117919 rolled back. Sets: CoachProfileSets'.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('CoachProfileSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117909 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = _CoachUserID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager'))
       AND NOT EXISTS (SELECT 1 FROM `CoachProfiles` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = _CoachUserID) THEN
        SELECT 117904 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `CoachProfileApply`(_ClubID, _CoachUserID, _Changes, _UserID, 0, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    CALL `CoachProfileSets`(_ClubID, _CoachUserID, _UserID, 1, 1);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
