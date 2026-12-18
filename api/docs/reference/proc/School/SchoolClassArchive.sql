USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassArchive`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassArchive`(
    IN _ClassID INT UNSIGNED,
    IN _UserID  INT UNSIGNED,
    IN _Archive TINYINT UNSIGNED       -- 1 = the school year is over, 0 = back in use
)
MyProc:BEGIN
    -- End of the school year: the class and its lists stay ("who was in Ana's class
    -- in first grade") and move to the "Earlier years" section.
    --
    -- Archiving is never gated: it is how a slot comes back under an allowance.
    -- Bringing one back counts again, so it goes through ModuleQuotaCheck.
    --
    -- DB 42: archiving ends the GROUP: whichever year is sent, it is the group's
    -- latest year (its highest ClassID) that is archived or brought back. Past years
    -- are always archived -- SchoolClassNewYear archived them -- and stay so.
    --
    -- Exit codes: 0 ok | 103001 not a member | 103302 allowance used up
    --   | 105201 no such class | 105202 not yours to change.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;
    DECLARE mylatest  INT UNSIGNED DEFAULT 0;

    -- The group's latest year; access is checked on that row.
    SELECT IFNULL(MAX(l.`ClassID`), 0) INTO mylatest
        FROM `SchoolClasses` c
        INNER JOIN `SchoolClasses` l ON l.`GroupID` = c.`GroupID` AND l.`HouseholdID` = c.`HouseholdID`
        WHERE c.`ClassID` = _ClassID;

    CALL `SchoolClassAccess`(mylatest, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = 105201;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mycanedit = 0 THEN
        SET mycode = 105202;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_Archive, 1) = 0 THEN
        IF (SELECT `IsArchived` FROM `SchoolClasses` WHERE `ClassID` = mylatest) = 0 THEN
            -- Already in use: nothing to bring back, nothing to count.
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        CALL `ModuleQuotaCheck`(_UserID, myhouse, 'school', myenabled, myallowed);
        IF myallowed = 0 THEN
            SET mycode = 103302;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        UPDATE `SchoolClasses` SET `IsArchived` = 0 WHERE `ClassID` = mylatest;
    ELSE
        UPDATE `SchoolClasses` SET `IsArchived` = 1 WHERE `ClassID` = mylatest;
    END IF;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
