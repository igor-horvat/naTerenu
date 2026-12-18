USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonSave`;
DELIMITER $$
CREATE PROCEDURE `PersonSave`(
    IN _PersonID           INT UNSIGNED,      -- 0 creates, in _HouseholdID
    IN _HouseholdID        INT UNSIGNED,
    IN _UserID             INT UNSIGNED,
    -- Every field below: NULL keeps it (on create: the default).
    IN _Name               VARCHAR(100),      -- ignored for a member: My family names them
    IN _Circle             VARCHAR(10),
    IN _RelationLabel      VARCHAR(40),
    IN _BirthDate          VARCHAR(10),       -- 'YYYY-MM-DD' sets, '' clears, NULL keeps
    IN _YearKnown          TINYINT UNSIGNED,
    IN _Phone              VARCHAR(30),
    IN _Email              VARCHAR(120),
    IN _Notes              VARCHAR(500),
    IN _Remind             TINYINT UNSIGNED,  -- the birthday's, when there is one
    IN _ReminderDaysBefore TINYINT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. Add or change a person in the family's list. Core: not gated on a module.
    -- Who may change one: PersonAccess. Setting or clearing the birth date adds or
    -- removes their birthday (PersonBirthdaySync) -- the birthday IS the date.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105501 no such person
    --   | 105502 not yours to change | 105503 a person needs a name
    --   | 105504 not a birth date (bad, or in the future) | 105512 the list is full.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE mymember  INT UNSIGNED DEFAULT NULL;
    DECLARE mydate    DATE DEFAULT NULL;
    DECLARE myname    VARCHAR(100) DEFAULT NULL;
    DECLARE mycircle  VARCHAR(10) DEFAULT NULL;
    DECLARE myid      INT UNSIGNED DEFAULT 0;

    IF IFNULL(_PersonID, 0) > 0 THEN
        CALL `PersonAccess`(_PersonID, _UserID, myhouse, myrole, mycanedit);
        IF myhouse = 0 OR myhouse <> _HouseholdID THEN
            SET mycode = 105501;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        IF myrole < 0 THEN
            SET mycode = 103001;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        IF mycanedit = 0 THEN
            SET mycode = 105502;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        SELECT p.`UserID` INTO mymember FROM `People` p WHERE p.`PersonID` = _PersonID;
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
    END IF;

    SET myname = IF(_Name IS NULL, NULL, LEFT(TRIM(_Name), 100));
    IF myname = '' OR (IFNULL(_PersonID, 0) = 0 AND myname IS NULL) THEN
        SET mycode = 105503;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    SET mycircle = IF(_Circle IN ('family', 'friends', 'school', 'work', 'other'), _Circle, NULL);

    -- A birthday in the future is a typo every time (BirthdayCreate's rule).
    IF IFNULL(_BirthDate, '') <> '' THEN
        SET mydate = STR_TO_DATE(_BirthDate, '%Y-%m-%d');
        IF mydate IS NULL OR mydate > CURDATE() THEN
            SET mycode = 105504;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;

    IF IFNULL(_PersonID, 0) > 0 THEN
        UPDATE `People`
            SET `Name`          = IF(mymember IS NOT NULL OR myname IS NULL, `Name`, myname),
                `Circle`        = IFNULL(mycircle, `Circle`),
                `RelationLabel` = IFNULL(LEFT(TRIM(_RelationLabel), 40), `RelationLabel`),
                `BirthDate`     = IF(_BirthDate IS NULL, `BirthDate`, mydate),
                `YearKnown`     = IFNULL(_YearKnown, `YearKnown`),
                `Phone`         = IFNULL(LEFT(TRIM(_Phone), 30), `Phone`),
                `Email`         = IFNULL(LEFT(TRIM(_Email), 120), `Email`),
                `Notes`         = IFNULL(LEFT(_Notes, 500), `Notes`)
            WHERE `PersonID` = _PersonID;
        SET myid = _PersonID;
    ELSE
        IF (SELECT COUNT(*) FROM `People` WHERE `HouseholdID` = _HouseholdID AND `IsDeleted` = 0) >= 3000 THEN
            SET mycode = 105512;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        INSERT INTO `People`
            (`HouseholdID`, `Name`, `Circle`, `RelationLabel`, `BirthDate`, `YearKnown`,
             `Phone`, `Email`, `Notes`, `CreatedByUserID`)
        VALUES
            (_HouseholdID, myname, IFNULL(mycircle, 'family'), LEFT(TRIM(IFNULL(_RelationLabel, '')), 40),
             mydate, IFNULL(_YearKnown, 1), LEFT(TRIM(IFNULL(_Phone, '')), 30),
             LEFT(TRIM(IFNULL(_Email, '')), 120), LEFT(IFNULL(_Notes, ''), 500), _UserID);
        SET myid = LAST_INSERT_ID();
    END IF;

    CALL `PersonBirthdaySync`(myid, _UserID, _Remind, _ReminderDaysBefore);

    SELECT 'person' AS _set, p.`PersonID`, b.`BirthdayID`
        FROM `People` p
        LEFT JOIN `Birthdays` b ON b.`PersonID` = p.`PersonID` AND b.`IsDeleted` = 0
        WHERE p.`PersonID` = myid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
