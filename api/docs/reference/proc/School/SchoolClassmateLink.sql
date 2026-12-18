USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassmateLink`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassmateLink`(
    IN _ClassmateID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _PersonID    INT UNSIGNED     -- the person to link; 0 / NULL = unlink
)
MyProc:BEGIN
    -- DB 39. Link a classmate to a person in People, or unlink them back to just a name.
    -- Whoever may change the class (SchoolClassAccess).
    --
    -- Link: after the "+" in the app made the person (PersonSave, pre-filled from this
    -- row), or to anybody already in the list. From then on the class shows that
    -- person's name and notes; notes the row had go to a person who has none yet.
    -- Gated like a save: the module must be on.
    --
    -- Unlink: only the link in THIS class goes. The row keeps the person's current
    -- name and notes as its own, the person in People is not changed. Never gated.
    --
    -- Sets: 'classmate', then exit_code.
    -- Exit codes: 0 ok | 103001 not a member | 103301 module off
    --   | 105202 not yours to change | 105205 no such classmate
    --   | 105209 already in this class | 105501 no such person
    --   | 105510 a child cannot be their own parent.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;
    DECLARE myclass   INT UNSIGNED DEFAULT 0;
    DECLARE myperson  INT UNSIGNED DEFAULT NULL;

    SELECT sm.`ClassID` INTO myclass FROM `SchoolClassmates` sm WHERE sm.`ClassmateID` = _ClassmateID LIMIT 1;
    CALL `SchoolClassAccess`(myclass, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = 105205;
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
        IF EXISTS (SELECT 1 FROM `SchoolClassmates`
                    WHERE `ClassID` = myclass AND `PersonID` = myperson AND `ClassmateID` <> _ClassmateID) THEN
            SET mycode = 105209;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `SchoolClassmateParents`
                    WHERE `ClassmateID` = _ClassmateID AND `PersonID` = myperson) THEN
            SET mycode = 105510;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;

        UPDATE `People` p INNER JOIN `SchoolClassmates` sm ON sm.`ClassmateID` = _ClassmateID
            SET p.`Notes` = sm.`Notes`
            WHERE p.`PersonID` = myperson AND p.`Notes` = '' AND sm.`Notes` <> '' AND sm.`PersonID` IS NULL;
        UPDATE `SchoolClassmates` sm INNER JOIN `People` p ON p.`PersonID` = myperson
            SET sm.`PersonID` = myperson,
                sm.`Name`     = p.`Name`,
                sm.`Notes`    = p.`Notes`
            WHERE sm.`ClassmateID` = _ClassmateID;
    ELSE
        UPDATE `SchoolClassmates` sm
            LEFT JOIN `People` p ON p.`PersonID` = sm.`PersonID`
            SET sm.`Name`     = IFNULL(p.`Name`, sm.`Name`),
                sm.`Notes`    = IFNULL(p.`Notes`, sm.`Notes`),
                sm.`PersonID` = NULL
            WHERE sm.`ClassmateID` = _ClassmateID;
    END IF;

    SELECT 'classmate' AS _set, sm.`ClassmateID`, sm.`ClassID`, sm.`PersonID`, sm.`Name`
        FROM `SchoolClassmates` sm WHERE sm.`ClassmateID` = _ClassmateID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
