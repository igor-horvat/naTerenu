USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachProfileGet`;
DELIMITER $$
CREATE PROCEDURE `CoachProfileGet`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _CoachUserID INT UNSIGNED       -- the coach (0 = the caller: "my profile")
)
MyProc:BEGIN
    -- ONE COACH'S PROFILE (PLAN §4.12 "Who: secretary and president; a coach sees and proposes their own"; task 21): the
    -- president or the secretary any coach or team manager of the club; a coach / team manager THEMSELF. The coach register
    -- is an (Uprava) feature (ClubPlanCheck 2). Codes: 117001 no role there | 117904 not a coach of the club, or not yours
    -- (403) | 117401. Sets: CoachProfileSets'.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT IF(IFNULL(_CoachUserID, 0) = 0, _UserID, _CoachUserID);
    DECLARE myboard TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mysec = 1, 1, 0);
    IF myboard = 0 AND mytarget <> _UserID THEN
        SELECT 117904 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = mytarget AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager'))
       AND NOT EXISTS (SELECT 1 FROM `CoachProfiles` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = mytarget) THEN
        SELECT 117904 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mywc);
    CALL `CoachProfileSets`(_ClubID, mytarget, _UserID, myboard, IF(mywc = 0, 1, 0));
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
