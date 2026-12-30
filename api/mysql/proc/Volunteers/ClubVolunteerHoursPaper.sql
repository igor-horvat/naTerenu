USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerHoursPaper`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerHoursPaper`(
    IN _UserID  INT UNSIGNED,
    IN _HoursID INT UNSIGNED
)
MyProc:BEGIN
    -- HOURS CONFIRMED ON PAPER (PLAN §4.28 step 6; task 83): a person from outside (no account), or anyone who signed the club's paper
    -- list -- the president or the secretary records the confirmation (ConfirmedHow 'paper', who recorded it). The paper stays in the
    -- club's file. Audited by the controller (volunteers.hours_paper). POST /volunteer-hours/:id/paper.
    -- Codes: 118321 | 118301 | 117003 | 117004 | 118327 | 117010. Sets: hours { HoursID, Status }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myhours INT UNSIGNED DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerHoursPaper: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT h.`HoursID`, h.`ClubID`, h.`Status` INTO myhours, myclub, mystatus FROM `VolunteerHours` h WHERE h.`HoursID` = _HoursID LIMIT 1;
    IF IFNULL(myhours, 0) = 0 THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerBoardAccess`(_UserID, myclub, 1, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118321, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'confirmed' THEN
        SELECT 118327 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    UPDATE `VolunteerHours` h SET h.`Status` = 'confirmed', h.`ConfirmedHow` = 'paper', h.`ConfirmedByUserID` = _UserID,
            h.`ConfirmedByName` = IFNULL(mybyname, ''), h.`ConfirmedAt` = UTC_TIMESTAMP()
        WHERE h.`HoursID` = myhours AND h.`Status` <> 'confirmed';
    COMMIT;
    SELECT 'hours' AS _set, myhours AS `HoursID`, 'confirmed' AS `Status`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
