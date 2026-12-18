USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassAccess`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassAccess`(
    IN  _ClassID  INT UNSIGNED,
    IN  _UserID   INT UNSIGNED,
    OUT _House    INT UNSIGNED,
    OUT _Role     INT,
    OUT _CanEdit  TINYINT
)
MyProc:BEGIN
    -- The ONE place the school module's rule lives: who may see a class and who may
    -- change it (and its contacts and classmates). Every School* proc that takes an
    -- id calls this first and turns the answer into its exit code:
    --
    --   _House = 0         no such class                 -> 105201
    --   _Role  < 0         not a member of its family    -> 103001
    --   _CanEdit = 0       an adult, whoever added it, or the child it is for
    --                      may change it; anybody else   -> 105202
    --
    -- Answers only; it raises nothing and writes nothing.
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycreator INT UNSIGNED DEFAULT 0;
    DECLARE myfor     INT UNSIGNED DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;

    SET _House = 0;
    SET _Role = -1;
    SET _CanEdit = 0;

    SELECT c.`HouseholdID`, c.`CreatedByUserID`, IFNULL(c.`ForUserID`, 0)
        INTO myhouse, mycreator, myfor
        FROM `SchoolClasses` c
        WHERE c.`ClassID` = _ClassID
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

    SET _CanEdit = IF(myrole IN (0, 1) OR mycreator = _UserID OR myfor = _UserID, 1, 0);
END $$
DELIMITER ;
