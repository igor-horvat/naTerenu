USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonAccess`;
DELIMITER $$
CREATE PROCEDURE `PersonAccess`(
    IN  _PersonID INT UNSIGNED,
    IN  _UserID   INT UNSIGNED,
    OUT _House    INT UNSIGNED,         -- 0 = no such (live) person
    OUT _Role     INT,                  -- -1 = the caller is not in that family
    OUT _CanEdit  TINYINT
)
MyProc:BEGIN
    -- DB 36. Who may change a person: an adult (owner or adult), whoever added them,
    -- or the person themself (their own phone, their own birthday). Anybody else in the
    -- family reads. The SchoolClassAccess shape: a helper, no result set.
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycreator INT UNSIGNED DEFAULT 0;
    DECLARE myuser    INT UNSIGNED DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;

    SET _House = 0;
    SET _Role = -1;
    SET _CanEdit = 0;

    SELECT p.`HouseholdID`, p.`CreatedByUserID`, IFNULL(p.`UserID`, 0)
        INTO myhouse, mycreator, myuser
        FROM `People` p
        WHERE p.`PersonID` = _PersonID AND p.`IsDeleted` = 0
        LIMIT 1;
    IF myhouse = 0 THEN
        LEAVE MyProc;
    END IF;
    SET _House = myhouse;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = myhouse AND hm.`UserID` = _UserID
        LIMIT 1;
    SET _Role = myrole;
    IF myrole < 0 THEN
        LEAVE MyProc;
    END IF;

    SET _CanEdit = IF(myrole IN (0, 1) OR mycreator = _UserID OR myuser = _UserID, 1, 0);
END $$
DELIMITER ;
