USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassDelete`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassDelete`(
    IN _ClassID    INT UNSIGNED,
    IN _UserID     INT UNSIGNED,
    -- DB 42: 1 = the whole group, every year of it; 0 / NULL = only this year.
    IN _WholeGroup TINYINT UNSIGNED
)
MyProc:BEGIN
    -- Delete a class with every contact and classmate in it (cascade), for good.
    -- Archive is the usual way out; this is for a class added by mistake, and for
    -- other families' names somebody wants gone. Never gated.
    --
    -- DB 42: a class is one year of a group (GroupID). Only this year goes, unless
    -- _WholeGroup. Deleting the LATEST year of a group that was in use (a "new
    -- school year" made by mistake) brings the year before it back into use -- one
    -- row out of the count, one in, so no allowance is involved. Every year of the
    -- group must be the caller's to change (SchoolClassAccess) for _WholeGroup.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105201 no such class
    --   | 105202 not yours to change.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE mygroup   INT UNSIGNED DEFAULT 0;
    DECLARE mylatest  INT UNSIGNED DEFAULT 0;
    DECLARE myactive  TINYINT DEFAULT 0;
    DECLARE myprev    INT UNSIGNED DEFAULT 0;
    DECLARE myid      INT UNSIGNED DEFAULT 0;

    CALL `SchoolClassAccess`(_ClassID, _UserID, myhouse, myrole, mycanedit);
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

    SELECT c.`GroupID`, IF(c.`IsArchived` = 0, 1, 0) INTO mygroup, myactive
        FROM `SchoolClasses` c WHERE c.`ClassID` = _ClassID;

    IF IFNULL(_WholeGroup, 0) = 1 THEN
        -- Every year must be theirs to change: "whose class" may differ per year.
        SET myid = 0;
        group_loop: LOOP
            SELECT IFNULL(MIN(c.`ClassID`), 0) INTO myid
                FROM `SchoolClasses` c
                WHERE c.`GroupID` = mygroup AND c.`HouseholdID` = myhouse AND c.`ClassID` > myid;
            IF myid = 0 THEN
                LEAVE group_loop;
            END IF;
            CALL `SchoolClassAccess`(myid, _UserID, myhouse, myrole, mycanedit);
            IF mycanedit = 0 THEN
                SET mycode = 105202;
                SELECT mycode AS exit_code;
                LEAVE MyProc;
            END IF;
        END LOOP;
        DELETE FROM `SchoolClasses` WHERE `GroupID` = mygroup AND `HouseholdID` = myhouse;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT IFNULL(MAX(c.`ClassID`), 0) INTO mylatest
        FROM `SchoolClasses` c WHERE c.`GroupID` = mygroup AND c.`HouseholdID` = myhouse;

    DELETE FROM `SchoolClasses` WHERE `ClassID` = _ClassID;

    -- The latest year, in use, gone: the year before it is the group's latest again.
    IF mylatest = _ClassID AND myactive = 1 THEN
        SELECT IFNULL(MAX(c.`ClassID`), 0) INTO myprev
            FROM `SchoolClasses` c WHERE c.`GroupID` = mygroup AND c.`HouseholdID` = myhouse;
        IF myprev > 0 THEN
            UPDATE `SchoolClasses` SET `IsArchived` = 0 WHERE `ClassID` = myprev;
        END IF;
    END IF;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
