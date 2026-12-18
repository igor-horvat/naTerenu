USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolParentLink`;
DELIMITER $$
CREATE PROCEDURE `SchoolParentLink`(
    IN _ParentID INT UNSIGNED,       -- SchoolClassmateParents
    IN _UserID   INT UNSIGNED,
    IN _PersonID INT UNSIGNED        -- the person to link; 0 / NULL = unlink
)
MyProc:BEGIN
    -- DB 39. Link a classmate's parent to a person in People, or unlink them back to
    -- just a name and phone. SchoolClassmateLink's twin: whoever may change the class;
    -- linking is gated like a save, unlinking never. A phone the row had goes to a
    -- person who has none yet; unlinking keeps the person's current name and phone as
    -- the row's own and changes nobody in People. No PersonRelations either way.
    --
    -- Sets: 'parent', then exit_code.
    -- Exit codes: 0 ok | 103001 not a member | 103301 module off
    --   | 105202 not yours to change | 105211 no such parent
    --   | 105212 already a parent of this classmate | 105501 no such person
    --   | 105510 a child cannot be their own parent.
    DECLARE mycode      INT DEFAULT 0;
    DECLARE myrole      INT DEFAULT -1;
    DECLARE myhouse     INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit   TINYINT DEFAULT 0;
    DECLARE myenabled   TINYINT DEFAULT 0;
    DECLARE myallowed   TINYINT DEFAULT 0;
    DECLARE myclass     INT UNSIGNED DEFAULT 0;
    DECLARE myclassmate INT UNSIGNED DEFAULT 0;
    DECLARE mychild     INT UNSIGNED DEFAULT NULL;
    DECLARE myperson    INT UNSIGNED DEFAULT NULL;

    SELECT sm.`ClassID`, sm.`ClassmateID`, sm.`PersonID` INTO myclass, myclassmate, mychild
        FROM `SchoolClassmateParents` cp
        INNER JOIN `SchoolClassmates` sm ON sm.`ClassmateID` = cp.`ClassmateID`
        WHERE cp.`ParentID` = _ParentID LIMIT 1;
    CALL `SchoolClassAccess`(myclass, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = 105211;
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

    IF IFNULL(_PersonID, 0) > 0 THEN
        CALL `ModuleQuotaCheck`(_UserID, myhouse, 'school', myenabled, myallowed);
        IF myenabled = 0 AND myallowed = 0 THEN
            SET mycode = 103301;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        CALL `PersonResolve`(myhouse, _UserID, _PersonID, NULL, NULL, NULL, NULL, 0, myperson, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        IF myperson = mychild THEN
            SET mycode = 105510;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `SchoolClassmateParents`
                    WHERE `ClassmateID` = myclassmate AND `PersonID` = myperson AND `ParentID` <> _ParentID) THEN
            SET mycode = 105212;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;

        UPDATE `People` p INNER JOIN `SchoolClassmateParents` cp ON cp.`ParentID` = _ParentID
            SET p.`Phone` = cp.`Phone`
            WHERE p.`PersonID` = myperson AND p.`Phone` = '' AND cp.`Phone` <> '' AND cp.`PersonID` IS NULL;
        UPDATE `SchoolClassmateParents` cp INNER JOIN `People` p ON p.`PersonID` = myperson
            SET cp.`PersonID` = myperson,
                cp.`Name`     = p.`Name`,
                cp.`Phone`    = p.`Phone`
            WHERE cp.`ParentID` = _ParentID;
    ELSE
        UPDATE `SchoolClassmateParents` cp
            LEFT JOIN `People` p ON p.`PersonID` = cp.`PersonID`
            SET cp.`Name`     = IFNULL(p.`Name`, cp.`Name`),
                cp.`Phone`    = IFNULL(p.`Phone`, cp.`Phone`),
                cp.`PersonID` = NULL
            WHERE cp.`ParentID` = _ParentID;
    END IF;

    SELECT 'parent' AS _set, cp.`ParentID`, cp.`ClassmateID`, cp.`PersonID`, cp.`Name`, cp.`Phone`
        FROM `SchoolClassmateParents` cp WHERE cp.`ParentID` = _ParentID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
