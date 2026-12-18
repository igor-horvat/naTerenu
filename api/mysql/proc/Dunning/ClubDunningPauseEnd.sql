USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDunningPauseEnd`;
DELIMITER $$
CREATE PROCEDURE `ClubDunningPauseEnd`(
    IN _UserID  INT UNSIGNED,
    IN _PauseID INT UNSIGNED
)
MyProc:BEGIN
    -- END A PAUSE EARLY (PLAN §4.6 step 3; task 15): THE TREASURER OR THE PRESIDENT of the pause's club (from its
    -- row). The reminders follow from the next daily step on (a step reached during the pause goes then, once).
    -- Audited by the controller (dunning.pause-end).
    -- Codes: 117661 no such pause in a club of yours | 117002 | 117003 | 117004 | 117664 already ended.
    -- Sets: pause { PauseID, ClubID, MemberID, EndedAt }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myended DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT p.`ClubID`, p.`EndedAt` INTO myclub, myended FROM `DunningPauses` p WHERE p.`PauseID` = _PauseID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117661 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117661 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myended IS NOT NULL THEN
        SELECT 117664 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    UPDATE `DunningPauses` SET `EndedAt` = NOW(), `EndedByUserID` = _UserID, `EndedByName` = myname
        WHERE `PauseID` = _PauseID AND `EndedAt` IS NULL;
    SELECT 'pause' AS _set, p.`PauseID`, p.`ClubID`, p.`MemberID`, p.`EndedAt` FROM `DunningPauses` p WHERE p.`PauseID` = _PauseID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
