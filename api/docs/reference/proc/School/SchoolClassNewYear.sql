USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassNewYear`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassNewYear`(
    IN _ClassID    INT UNSIGNED,       -- the group's LATEST year, copied
    IN _UserID     INT UNSIGNED,
    IN _ClassName  VARCHAR(40),        -- the new year's name ("2.b" -> "3.b"); empty = as it was
    IN _SchoolYear VARCHAR(20)         -- the new year ("2027/28"); the app suggests the next one
)
MyProc:BEGIN
    -- DB 42. "New school year": the next year of the same group (GroupID). A new row
    -- copies the latest year -- whose class, institution, notes, who added it (so
    -- SchoolClassAccess answers the same), every contact, every classmate and each
    -- one's parents; linked ones stay linked to the same People -- and the latest
    -- year is ARCHIVED. Nothing else in it changes, now or later: the family then
    -- removes who left and adds who came on the new year only.
    --
    -- Only from the latest year (105213): a second tap, or a stale screen, cannot
    -- fork the group. Whoever may change that year (SchoolClassAccess).
    --
    -- Allowance: the old year is archived in the same transaction, so a group in use
    -- stays ONE class against the allowance -- a new year takes no slot. A group
    -- that had ended (its latest year archived) comes back into use with it, which
    -- counts like a restore (103302 when the allowance is used up).
    --
    -- Sets: 'class' (the new year: ClassID, GroupID, ClassName), then exit_code.
    -- Exit codes: 0 ok | 10 database error (rolled back) | 103001 not a member
    --   | 103301 module off | 103302 allowance used up | 105201 no such class
    --   | 105202 not yours to change | 105213 not the latest year.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrole     INT DEFAULT -1;
    DECLARE myhouse    INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit  TINYINT DEFAULT 0;
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mygroup    INT UNSIGNED DEFAULT 0;
    DECLARE mywasoff   TINYINT DEFAULT 0;
    DECLARE mylatest   INT UNSIGNED DEFAULT 0;
    DECLARE mynewclass INT UNSIGNED DEFAULT 0;
    DECLARE myold      INT UNSIGNED DEFAULT 0;
    DECLARE mynewmate  INT UNSIGNED DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SELECT 10 AS exit_code;
    END;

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

    START TRANSACTION;

    -- Locks the group's rows, so two phones cannot both copy the same latest year.
    SELECT c.`GroupID`, c.`IsArchived` INTO mygroup, mywasoff
        FROM `SchoolClasses` c WHERE c.`ClassID` = _ClassID FOR UPDATE;
    SELECT MAX(c.`ClassID`) INTO mylatest
        FROM `SchoolClasses` c
        WHERE c.`GroupID` = mygroup AND c.`HouseholdID` = myhouse
        FOR UPDATE;
    IF mylatest <> _ClassID THEN
        ROLLBACK;
        SET mycode = 105213;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Archive first, then ask: a group in use frees its own slot for the new year.
    UPDATE `SchoolClasses` SET `IsArchived` = 1 WHERE `ClassID` = _ClassID AND `IsArchived` = 0;
    CALL `ModuleQuotaCheck`(_UserID, myhouse, 'school', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        ROLLBACK;
        SET mycode = IF(mywasoff = 1, 103302, 103301);
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    INSERT INTO `SchoolClasses`
        (`HouseholdID`, `GroupID`, `CreatedByUserID`, `ForPersonID`, `ForUserID`, `ForName`,
         `ClassName`, `SchoolName`, `SchoolYear`, `Notes`, `IsArchived`)
    SELECT c.`HouseholdID`, c.`GroupID`, c.`CreatedByUserID`, c.`ForPersonID`, c.`ForUserID`, c.`ForName`,
           IF(TRIM(IFNULL(_ClassName, '')) = '', c.`ClassName`, LEFT(TRIM(_ClassName), 40)),
           c.`SchoolName`, LEFT(TRIM(IFNULL(_SchoolYear, '')), 20), c.`Notes`, 0
        FROM `SchoolClasses` c WHERE c.`ClassID` = _ClassID;
    SET mynewclass = LAST_INSERT_ID();

    -- The grown-ups: the same people in the same roles.
    INSERT INTO `SchoolContacts` (`ClassID`, `HouseholdID`, `Role`, `PersonID`, `Label`, `IsEmergency`)
        SELECT mynewclass, sc.`HouseholdID`, sc.`Role`, sc.`PersonID`, sc.`Label`, sc.`IsEmergency`
            FROM `SchoolContacts` sc
            WHERE sc.`ClassID` = _ClassID
            ORDER BY sc.`ContactID`;

    -- Every classmate, one at a time so each one's parents follow them to the new
    -- row (an INSERT ... SELECT does not promise consecutive ids). A linked row
    -- takes the person's current name and notes as its copy, as a link does.
    SET myold = 0;
    mate_loop: LOOP
        SELECT IFNULL(MIN(sm.`ClassmateID`), 0) INTO myold
            FROM `SchoolClassmates` sm
            WHERE sm.`ClassID` = _ClassID AND sm.`ClassmateID` > myold;
        IF myold = 0 THEN
            LEAVE mate_loop;
        END IF;
        INSERT INTO `SchoolClassmates` (`ClassID`, `HouseholdID`, `PersonID`, `Name`, `Notes`)
            SELECT mynewclass, sm.`HouseholdID`, sm.`PersonID`,
                   IFNULL(p.`Name`, sm.`Name`), IFNULL(p.`Notes`, sm.`Notes`)
                FROM `SchoolClassmates` sm
                LEFT JOIN `People` p ON p.`PersonID` = sm.`PersonID` AND p.`IsDeleted` = 0
                WHERE sm.`ClassmateID` = myold;
        SET mynewmate = LAST_INSERT_ID();
        INSERT INTO `SchoolClassmateParents` (`ClassmateID`, `HouseholdID`, `PersonID`, `Name`, `Phone`, `SortOrder`)
            SELECT mynewmate, cp.`HouseholdID`, cp.`PersonID`,
                   IFNULL(pp.`Name`, cp.`Name`), IFNULL(pp.`Phone`, cp.`Phone`), cp.`SortOrder`
                FROM `SchoolClassmateParents` cp
                LEFT JOIN `People` pp ON pp.`PersonID` = cp.`PersonID` AND pp.`IsDeleted` = 0
                WHERE cp.`ClassmateID` = myold
                ORDER BY cp.`SortOrder`, cp.`ParentID`;
    END LOOP;

    COMMIT;

    SELECT 'class' AS _set, c.`ClassID`, c.`GroupID`, c.`ClassName`
        FROM `SchoolClasses` c WHERE c.`ClassID` = mynewclass;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
