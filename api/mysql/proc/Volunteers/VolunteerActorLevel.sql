USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerActorLevel`;
DELIMITER $$
CREATE PROCEDURE `VolunteerActorLevel`(
    IN  _UserID      INT UNSIGNED,
    IN  _VolunteerID INT UNSIGNED,
    OUT _Level       VARCHAR(10),    -- own | full | helper | '' (nothing)
    OUT _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- MAY THIS ACCOUNT ACT FOR THIS VOLUNTEER IN THE APP (PLAN §4.28 step 2; task 83): an account the club knows signing up for itself
    -- is 'own' (Kind adult, UserID); a member is MemberAccessCheck's answer (own = the member's own account, full = a guardian, helper =
    -- pratnja, who may do nothing here); a person from outside has no account and nobody acts for them in the app (the board does).
    -- Internal; selects nothing.
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mymember, myuser, myclub2 INT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Level = '', _ClubID = 0;
    SELECT v.`Kind`, v.`MemberID`, v.`UserID`, v.`ClubID` INTO mykind, mymember, myuser, _ClubID FROM `Volunteers` v WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 THEN
        SET _ClubID = 0; LEAVE MyProc;
    END IF;
    IF mykind = 'adult' AND myuser = _UserID THEN
        SET _Level = 'own';
    ELSEIF mykind = 'member' AND mymember IS NOT NULL THEN
        CALL `MemberAccessCheck`(_UserID, mymember, _Level, myclub2);
        SET _Level = IFNULL(_Level, '');
    END IF;
END $$

DELIMITER ;
