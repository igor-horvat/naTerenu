USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolContactSave`;
DELIMITER $$
CREATE PROCEDURE `SchoolContactSave`(
    IN _ContactID   INT UNSIGNED,      -- 0 creates, in _ClassID
    IN _ClassID     INT UNSIGNED,      -- read only on create; a contact never moves class
    IN _UserID      INT UNSIGNED,
    IN _Role        VARCHAR(20),
    IN _Name        VARCHAR(80),
    IN _Label       VARCHAR(80),
    IN _Phone       VARCHAR(30),
    IN _Email       VARCHAR(120),
    IN _IsEmergency TINYINT UNSIGNED,
    -- DB 36: the grown-up, picked from People. 0 / NULL = _Name / _Phone / _Email
    -- describe them: on create a person found by name or added (Circle 'school'), on
    -- an update the contact's own person, changed.
    IN _PersonID    INT UNSIGNED
)
MyProc:BEGIN
    -- Create (0) or update a teacher, staff member or emergency number of a class.
    -- Whoever may change the class may change its contacts (SchoolClassAccess).
    -- Adding one does not count against an allowance -- the class already did --
    -- but the module must be on.
    --
    -- DB 36: the grown-up is a person in the family's list -- name, phone and e-mail
    -- are theirs, so the same teacher of two siblings is typed in once. This row keeps
    -- what they are to THIS class: the role, the label, the emergency pin. A number
    -- with no name ("Ambulance") is a person named after its label, else its number.
    --
    -- Exit codes: 0 ok | 103001 not a member | 103301 module off
    --   | 105201 no such class | 105202 not yours to change | 105204 no such contact
    --   | 105206 needs a name or a phone | 105208 40 contacts already
    --   | 105501 no such person | 105512 the family's list is full.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;
    DECLARE myclass   INT UNSIGNED DEFAULT 0;
    DECLARE myid      INT UNSIGNED DEFAULT 0;
    DECLARE myperson  INT UNSIGNED DEFAULT NULL;
    DECLARE mymember  INT UNSIGNED DEFAULT NULL;
    DECLARE myname    VARCHAR(100) DEFAULT '';
    DECLARE mykeep    TINYINT DEFAULT 0;

    IF IFNULL(_ContactID, 0) > 0 THEN
        SELECT sc.`ClassID`, sc.`PersonID` INTO myclass, myperson
            FROM `SchoolContacts` sc WHERE sc.`ContactID` = _ContactID LIMIT 1;
        IF myclass = 0 THEN
            SET mycode = 105204;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    ELSE
        SET myclass = IFNULL(_ClassID, 0);
    END IF;

    CALL `SchoolClassAccess`(myclass, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = IF(IFNULL(_ContactID, 0) > 0, 105204, 105201);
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
    CALL `ModuleQuotaCheck`(_UserID, myhouse, 'school', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        SET mycode = 103301;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET myname = LEFT(COALESCE(NULLIF(TRIM(IFNULL(_Name, '')), ''), NULLIF(TRIM(IFNULL(_Label, '')), ''),
                               TRIM(IFNULL(_Phone, ''))), 100);
    IF IFNULL(_PersonID, 0) = 0 AND TRIM(IFNULL(_Name, '')) = '' AND TRIM(IFNULL(_Phone, '')) = '' THEN
        SET mycode = 105206;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_PersonID, 0) > 0 THEN
        CALL `PersonResolve`(myhouse, _UserID, _PersonID, NULL, NULL, NULL, NULL, 0, myperson, mycode);
    ELSEIF IFNULL(_ContactID, 0) = 0 THEN
        CALL `PersonResolve`(myhouse, _UserID, 0, myname, 'school', _Phone, _Email, 1, myperson, mycode);
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- What the form says about them is the person's, the way the class shows it --
    -- when the form is editing this contact's own person. A person picked, or found by
    -- name for a new contact, only gains what the form adds: a blank never clears the
    -- phone the list already has. A member's name is My family's.
    SET mykeep = IF(IFNULL(_PersonID, 0) > 0 OR IFNULL(_ContactID, 0) = 0, 1, 0);
    SELECT p.`UserID` INTO mymember FROM `People` p WHERE p.`PersonID` = myperson;
    UPDATE `People`
        SET `Name`  = IF(mymember IS NOT NULL OR mykeep = 1 OR myname = '', `Name`, myname),
            `Phone` = IF(mykeep = 1 AND TRIM(IFNULL(_Phone, '')) = '', `Phone`, LEFT(TRIM(IFNULL(_Phone, '')), 30)),
            `Email` = IF(mykeep = 1 AND TRIM(IFNULL(_Email, '')) = '', `Email`, LEFT(TRIM(IFNULL(_Email, '')), 120))
        WHERE `PersonID` = myperson;

    IF IFNULL(_ContactID, 0) > 0 THEN
        UPDATE `SchoolContacts`
            SET `Role`        = IFNULL(_Role, 'other'),
                `PersonID`    = myperson,
                `Label`       = IFNULL(_Label, ''),
                `IsEmergency` = IFNULL(_IsEmergency, 0)
            WHERE `ContactID` = _ContactID;
        SET myid = _ContactID;
    ELSE
        IF (SELECT COUNT(*) FROM `SchoolContacts` WHERE `ClassID` = myclass) >= 40 THEN
            SET mycode = 105208;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        INSERT INTO `SchoolContacts`
            (`ClassID`, `HouseholdID`, `Role`, `PersonID`, `Label`, `IsEmergency`)
        VALUES
            (myclass, myhouse, IFNULL(_Role, 'other'), myperson, IFNULL(_Label, ''), IFNULL(_IsEmergency, 0));
        SET myid = LAST_INSERT_ID();
    END IF;

    SELECT 'contact' AS _set, sc.`ContactID`, sc.`ClassID`, sc.`PersonID` FROM `SchoolContacts` sc WHERE sc.`ContactID` = myid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
