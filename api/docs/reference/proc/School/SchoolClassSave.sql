USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassSave`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassSave`(
    IN _ClassID     INT UNSIGNED,      -- 0 creates
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _ForUserID   INT UNSIGNED,      -- a member; NULL / 0 = see _ForPersonID / _ForName
    IN _ForName     VARCHAR(60),       -- DB 39: a name typed, not picked = just that name
    IN _ClassName   VARCHAR(40),
    IN _SchoolName  VARCHAR(120),
    IN _SchoolYear  VARCHAR(20),
    IN _Notes       VARCHAR(500),
    -- DB 36: whose class, picked from People. Wins over _ForUserID and _ForName.
    -- All three empty = the person who added it.
    IN _ForPersonID INT UNSIGNED
)
MyProc:BEGIN
    -- Create (0) or update a class. The whole form every time, not a patch.
    --
    -- DB 42: a class is one YEAR of a group (GroupID). Creating one starts a new
    -- group; an update changes only this year's row -- a past year too (a typo
    -- fixed), never the other years. The next year is SchoolClassNewYear.
    --
    -- Anyone in the family adds one. CHANGING one is SchoolClassAccess's rule: an
    -- adult, whoever added it, or the child it is for.
    --
    -- Exit codes: 0 ok | 103001 not a member | 103301 module off | 103302 allowance
    --   | 105201 no such class here | 105202 not yours to change
    --   | 105203 that member is not in this family | 105501 no such person (DB 36).
    -- DB 39: a typed name adds nobody to People, so 105503 / 105512 no longer come.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myid      INT UNSIGNED DEFAULT 0;
    DECLARE myfor     INT UNSIGNED DEFAULT NULL;
    DECLARE myperson  INT UNSIGNED DEFAULT NULL;
    DECLARE myname    VARCHAR(100) DEFAULT NULL;

    IF IFNULL(_ClassID, 0) > 0 THEN
        CALL `SchoolClassAccess`(_ClassID, _UserID, myhouse, myrole, mycanedit);
        IF myhouse = 0 OR myhouse <> _HouseholdID THEN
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
        CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'school', myenabled, myallowed);
        IF myenabled = 0 AND myallowed = 0 THEN
            SET mycode = 103301;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    ELSE
        SELECT hm.`Role` INTO myrole
            FROM `HouseholdMembers` hm
            INNER JOIN `Households` h
                ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
            WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
            LIMIT 1;
        IF myrole < 0 THEN
            SET mycode = 103001;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'school', myenabled, myallowed);
        IF myallowed = 0 THEN
            SET mycode = 103302;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;

    -- Whose class: a PERSON (People) -- picked, or a member -- or, DB 39, JUST A NAME
    -- ("my wife's high-school class"): a typed name that was not picked is not added
    -- to People any more. Nothing at all = whoever added it; on an update = as it was.
    -- ForUserID is the copy of their account PersonAccountSync would write; ForName a
    -- copy of the person's name, or the name itself.
    IF IFNULL(_ForPersonID, 0) > 0 THEN
        CALL `PersonResolve`(_HouseholdID, _UserID, _ForPersonID, NULL, NULL, NULL, NULL, 0, myperson, mycode);
    ELSEIF IFNULL(_ForUserID, 0) > 0 THEN
        IF NOT EXISTS (SELECT 1 FROM `HouseholdMembers`
                        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _ForUserID) THEN
            SET mycode = 105203;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        CALL `PersonEnsureMember`(_HouseholdID, _ForUserID);
        SELECT p.`PersonID` INTO myperson FROM `People` p
            WHERE p.`HouseholdID` = _HouseholdID AND p.`UserID` = _ForUserID LIMIT 1;
    ELSEIF TRIM(IFNULL(_ForName, '')) <> '' THEN
        SET myperson = NULL;
        SET myname = LEFT(TRIM(_ForName), 100);
    ELSEIF IFNULL(_ClassID, 0) > 0 THEN
        SELECT c.`ForPersonID`, c.`ForName` INTO myperson, myname
            FROM `SchoolClasses` c WHERE c.`ClassID` = _ClassID;
    ELSE
        CALL `PersonEnsureMember`(_HouseholdID, _UserID);
        SELECT p.`PersonID` INTO myperson FROM `People` p
            WHERE p.`HouseholdID` = _HouseholdID AND p.`UserID` = _UserID LIMIT 1;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myperson IS NOT NULL THEN
        SELECT p.`UserID`, p.`Name` INTO myfor, myname FROM `People` p WHERE p.`PersonID` = myperson;
    END IF;

    IF IFNULL(_ClassID, 0) > 0 THEN
        UPDATE `SchoolClasses`
            SET `ForPersonID` = myperson,
                `ForUserID`  = myfor,
                `ForName`    = IFNULL(myname, ''),
                `ClassName`  = _ClassName,
                `SchoolName` = IFNULL(_SchoolName, ''),
                `SchoolYear` = IFNULL(_SchoolYear, ''),
                `Notes`      = IFNULL(_Notes, '')
            WHERE `ClassID` = _ClassID;
        SET myid = _ClassID;
    ELSE
        INSERT INTO `SchoolClasses`
            (`HouseholdID`, `CreatedByUserID`, `ForPersonID`, `ForUserID`, `ForName`, `ClassName`, `SchoolName`, `SchoolYear`, `Notes`)
        VALUES
            (_HouseholdID, _UserID, myperson, myfor, IFNULL(myname, ''), _ClassName,
             IFNULL(_SchoolName, ''), IFNULL(_SchoolYear, ''), IFNULL(_Notes, ''));
        SET myid = LAST_INSERT_ID();
        -- DB 42: a new class is the first year of its own group. Later years come
        -- only from SchoolClassNewYear.
        UPDATE `SchoolClasses` SET `GroupID` = myid WHERE `ClassID` = myid;
    END IF;

    SELECT 'class' AS _set, c.`ClassID`, c.`GroupID`, c.`ClassName` FROM `SchoolClasses` c WHERE c.`ClassID` = myid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
