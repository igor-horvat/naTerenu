USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerAcceptCheck`;
DELIMITER $$
CREATE PROCEDURE `VolunteerAcceptCheck`(
    IN  _ClubID      INT UNSIGNED,
    IN  _VolunteerID INT UNSIGNED,
    IN  _ActionID    INT UNSIGNED,
    OUT _Code        INT
)
MyProc:BEGIN
    -- MAY THIS VOLUNTEER BE ACCEPTED ON THIS ACTION (PLAN §4.28 steps 3-4; task 83) -- the age rule (VolunteerAgeCheck), and on an action
    -- with children THE SAME CRIMINAL-RECORD CHECK AS A COACH (VolunteerChildWorkOk on the action's first day, or today when it has
    -- begun): 118308 no account to keep a check on, 118307 the neutral "the president must record a clear, current posebno uvjerenje"
    -- (it says none of: missing, expired, a ban). Internal; selects nothing.
    DECLARE myage INT DEFAULT NULL;
    DECLARE mykids, myok, myacct TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystart DATE DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0;
    CALL `VolunteerAgeCheck`(_VolunteerID, _ActionID, _Code, myage);
    IF _Code <> 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT a.`WithChildren`, a.`StartsOn` INTO mykids, mystart FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID LIMIT 1;
    IF mykids = 1 THEN
        CALL `VolunteerChildWorkOk`(_ClubID, _VolunteerID, GREATEST(IFNULL(mystart, mytoday), mytoday), myok, myacct);
        IF myacct = 0 THEN
            SET _Code = 118308;
        ELSEIF myok = 0 THEN
            SET _Code = 118307;
        END IF;
    END IF;
END $$

DELIMITER ;
