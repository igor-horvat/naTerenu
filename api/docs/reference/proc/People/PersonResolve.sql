USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonResolve`;
DELIMITER $$
CREATE PROCEDURE `PersonResolve`(
    IN  _HouseholdID INT UNSIGNED,
    IN  _UserID      INT UNSIGNED,
    IN  _PersonID    INT UNSIGNED,      -- somebody already in the family's list; 0 / NULL = make one
    IN  _Name        VARCHAR(100),      -- the new person's name (ignored when _PersonID is given)
    IN  _Circle      VARCHAR(10),       -- the new person's circle; NULL = 'family'
    IN  _Phone       VARCHAR(30),
    IN  _Email       VARCHAR(120),
    -- A typed name may be somebody already in the list. 0 = always a new person;
    -- 1 = the ONE live person of that name in the same group (school, or everybody
    -- else), unless both have a phone and they differ; 2 = the same, and the phones
    -- must match (a parent: two Ivanas in one class are common).
    IN  _Reuse       TINYINT,
    OUT _Person      INT UNSIGNED,
    OUT _Code        INT
)
MyProc:BEGIN
    -- DB 36. "Pick somebody, or type a new name" -- the one way every feature names a
    -- person (Birthdays, Secret Santa, School, Medications). Picked: they must be a live
    -- person of THIS family. Typed: the one person of that name (see _Reuse), else they
    -- are added to the list, so the next feature finds them there.
    --
    -- The caller has checked membership already. A helper: no result set; _Code is
    -- 0, 105501 (no such person here), 105503 (a new person needs a name) or 105512
    -- (the family's list is full).
    DECLARE myname   VARCHAR(100) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 100);
    DECLARE myphone  VARCHAR(30)  DEFAULT LEFT(TRIM(IFNULL(_Phone, '')), 30);
    DECLARE mycircle VARCHAR(10)  DEFAULT IF(_Circle IN ('family', 'friends', 'school', 'work', 'other'), _Circle, 'family');
    DECLARE myn      INT DEFAULT 0;
    DECLARE myfound  INT UNSIGNED DEFAULT NULL;

    SET _Person = NULL;
    SET _Code = 0;

    IF IFNULL(_PersonID, 0) > 0 THEN
        SELECT p.`PersonID` INTO _Person FROM `People` p
            WHERE p.`PersonID` = _PersonID AND p.`HouseholdID` = _HouseholdID AND p.`IsDeleted` = 0
            LIMIT 1;
        IF _Person IS NULL THEN
            SET _Code = 105501;
        END IF;
        LEAVE MyProc;
    END IF;

    IF myname = '' THEN
        SET _Code = 105503;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_Reuse, 0) > 0 THEN
        SELECT COUNT(*), MIN(p.`PersonID`) INTO myn, myfound FROM `People` p
            WHERE p.`HouseholdID` = _HouseholdID AND p.`IsDeleted` = 0 AND TRIM(p.`Name`) = myname
              AND (p.`Circle` = 'school') = (mycircle = 'school')
              AND (CASE WHEN _Reuse = 2 THEN myphone <> '' AND p.`Phone` = myphone
                        ELSE p.`Phone` = '' OR myphone = '' OR p.`Phone` = myphone END);
        IF myn = 1 THEN
            SET _Person = myfound;
            -- What the list lacks, the new mention may know.
            UPDATE `People`
                SET `Phone` = IF(`Phone` = '', myphone, `Phone`),
                    `Email` = IF(`Email` = '', LEFT(TRIM(IFNULL(_Email, '')), 120), `Email`)
                WHERE `PersonID` = myfound;
            LEAVE MyProc;
        END IF;
    END IF;
    IF (SELECT COUNT(*) FROM `People` WHERE `HouseholdID` = _HouseholdID AND `IsDeleted` = 0) >= 3000 THEN
        SET _Code = 105512;
        LEAVE MyProc;
    END IF;

    INSERT INTO `People` (`HouseholdID`, `Name`, `Circle`, `Phone`, `Email`, `CreatedByUserID`)
        VALUES (_HouseholdID, myname, mycircle, myphone, LEFT(TRIM(IFNULL(_Email, '')), 120), _UserID);
    SET _Person = LAST_INSERT_ID();
END $$
DELIMITER ;
