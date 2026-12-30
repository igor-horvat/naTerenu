USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerAgeCheck`;
DELIMITER $$
CREATE PROCEDURE `VolunteerAgeCheck`(
    IN  _VolunteerID INT UNSIGNED,
    IN  _ActionID    INT UNSIGNED,
    OUT _Code        INT,             -- 0 = may volunteer on this action
    OUT _Age         INT              -- the age on the day (NULL without a birth date)
)
MyProc:BEGIN
    -- THE AGE RULE (PLAN §4.28 step 3; Zakon o volonterstvu NN 58/07, 22/13, 84/21, čl. 12 and 13; task 83) -- THE ONE PLACE in SQL
    -- (volunteerRules.ts ageRule is the twin, the same checks in the same order). The age is on the action's first day, or today
    -- when the action has begun (a long-term one). The birth date: the member's record when it has one, else the volunteer's row.
    --   no birth date                       118310 (needed for the rule and the report)
    --   18 or older                         0
    --   under 18 without a parent's WRITTEN consent -- a full guardian's tap (MemberConsentCheck 'volunteering') or the signed
    --        paper the board recorded (Volunteers.PaperConsentOn)                                  118311 (čl. 12(1), 13(2))
    --   under 18 on an action of higher risk                                                       118312 (čl. 12(2), (5))
    --   under 15 on an action that is not educational (odgoj za volontiranje)                      118314 (čl. 13(1))
    --   under 15 abroad; 15-17 abroad without an adult of the club going with them                  118313 (čl. 12(5))
    --   under 15 and the action's daily times not set or not inside 06:00-23:00                    118315 (čl. 13(3))
    -- Internal; selects nothing.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mybirth, mystart, mypaper DATE DEFAULT NULL;
    DECLARE mymember INT UNSIGNED DEFAULT NULL;
    DECLARE myrisk, myabroad, myacc, myedu, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfrom, myto TIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0, _Age = NULL;
    SELECT IFNULL(m.`BirthDate`, v.`BirthDate`), v.`MemberID`, v.`PaperConsentOn` INTO mybirth, mymember, mypaper
        FROM `Volunteers` v LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    SELECT a.`StartsOn`, a.`HigherRisk`, a.`Abroad`, a.`MinorsAccompanied`, a.`Educational`, a.`StartTime`, a.`EndTime`
        INTO mystart, myrisk, myabroad, myacc, myedu, myfrom, myto
        FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID LIMIT 1;
    IF mybirth IS NULL THEN
        SET _Code = 118310; LEAVE MyProc;
    END IF;
    SET _Age = TIMESTAMPDIFF(YEAR, mybirth, GREATEST(IFNULL(mystart, mytoday), mytoday));
    IF _Age >= 18 THEN
        LEAVE MyProc;
    END IF;
    IF mymember IS NOT NULL THEN
        CALL `MemberConsentCheck`(mymember, 'volunteering', myhas);
    END IF;
    IF IFNULL(myhas, 0) = 0 AND mypaper IS NULL THEN
        SET _Code = 118311; LEAVE MyProc;
    END IF;
    IF myrisk = 1 THEN
        SET _Code = 118312; LEAVE MyProc;
    END IF;
    IF _Age < 15 AND myedu = 0 THEN
        SET _Code = 118314; LEAVE MyProc;
    END IF;
    IF myabroad = 1 AND (_Age < 15 OR myacc = 0) THEN
        SET _Code = 118313; LEAVE MyProc;
    END IF;
    IF _Age < 15 AND (myfrom IS NULL OR myto IS NULL OR myfrom < '06:00:00' OR myto > '23:00:00' OR myto <= myfrom) THEN
        SET _Code = 118315; LEAVE MyProc;
    END IF;
END $$

DELIMITER ;
