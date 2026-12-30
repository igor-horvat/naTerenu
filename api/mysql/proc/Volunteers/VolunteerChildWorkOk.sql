USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerChildWorkOk`;
DELIMITER $$
CREATE PROCEDURE `VolunteerChildWorkOk`(
    IN  _ClubID      INT UNSIGNED,
    IN  _VolunteerID INT UNSIGNED,
    IN  _Day         DATE,             -- the day the work is for (NULL = today)
    OUT _Ok          TINYINT UNSIGNED, -- 1 = may work with children that day
    OUT _HasAccount  TINYINT UNSIGNED  -- 0 = no account to keep a check on (a person from outside, a child without an own account)
)
MyProc:BEGIN
    -- WORK WITH CHILDREN NEEDS THE SAME CRIMINAL-RECORD CHECK AS A COACH (PLAN §4.28 step 4, §4.13; task 83): the volunteer's account
    -- (Kind adult: UserID; a member: the record's person's account) asked through task 72's rule, LessonCoachMinorsOk -- no ban of the
    -- club in force, a clear posebno uvjerenje on file whose next check has not passed. The answer is YES / NO only: the callers refuse
    -- with one neutral code (118307) or show "provjera: u redu / nije u redu" to the board; no date, no check row, no ban leaves here.
    -- A volunteer with no account cannot have a check kept (118308 at the callers). Internal; selects nothing.
    DECLARE myuser INT UNSIGNED DEFAULT NULL;
    DECLARE mywhy VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Ok = 0, _HasAccount = 0;
    SELECT IFNULL(v.`UserID`, p.`UserID`) INTO myuser FROM `Volunteers` v
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` AND v.`Kind` = 'member'
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE v.`VolunteerID` = _VolunteerID AND v.`ClubID` = _ClubID LIMIT 1;
    IF myuser IS NULL OR NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = myuser AND u.`DeletedAt` IS NULL) THEN
        LEAVE MyProc;
    END IF;
    SET _HasAccount = 1;
    CALL `LessonCoachMinorsOk`(_ClubID, myuser, _Day, _Ok, mywhy);
    SET _Ok = IFNULL(_Ok, 0);
END $$

DELIMITER ;
