USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerHoursDelete`;
DELIMITER $$
CREATE PROCEDURE `VolunteerHoursDelete`(
    IN _UserID  INT UNSIGNED,
    IN _HoursID INT UNSIGNED
)
MyProc:BEGIN
    -- AN ENTRY MADE BY MISTAKE (PLAN §4.28 step 6; task 83): the leader, the president or the secretary deletes an entry that is NOT
    -- confirmed (a confirmed one stays: 118325). DELETE /volunteer-hours/:id.
    -- Codes: 118321 | 118301 | 117003 | 117004 | 118325 | 117010. Sets: hours { HoursID, ActionID, ClubID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myaction, myhours INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleader, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerHoursDelete: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT h.`HoursID`, h.`ActionID`, h.`Status` INTO myhours, myaction, mystatus FROM `VolunteerHours` h WHERE h.`HoursID` = _HoursID LIMIT 1;
    IF IFNULL(myhours, 0) = 0 THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerActionAccess`(_UserID, myaction, 1, mycode, myclub, myboard, myleader, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 118302, 118321, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'confirmed' THEN
        SELECT 118325 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    DELETE FROM `VolunteerHours` WHERE `HoursID` = myhours AND `Status` <> 'confirmed';
    COMMIT;
    SELECT 'hours' AS _set, myhours AS `HoursID`, myaction AS `ActionID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
