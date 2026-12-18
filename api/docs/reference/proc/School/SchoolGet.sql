USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolGet`;
DELIMITER $$
CREATE PROCEDURE `SchoolGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- The family's classes -- every year of every group (DB 42), archived ones too
    -- (IsArchived = 1: past years, and groups that ended) -- with every contact and
    -- classmate of them. A family has a handful of classes and a
    -- few dozen children in each, so this is one answer, not a page.
    --
    -- Every member sees everything: there is no private class. CanEdit is
    -- SchoolClassAccess's rule, worked out here per row.
    --
    -- Sets: 'classes', 'groups' (DB 42), 'contacts', 'classmates', 'parents', then exit_code.
    -- Exit codes: 0 ok | 103001 not a member.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole INT DEFAULT -1;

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

    -- DB 42: every YEAR of every group is a row here; GroupID ties them together.
    -- IsLatest = the group's latest year (its highest ClassID), the one the overview
    -- shows and the class opens on; YearIndex counts the years from 1, oldest first.
    SELECT 'classes' AS _set,
        c.`ClassID`, c.`GroupID`, c.`HouseholdID`, c.`CreatedByUserID`, c.`ForPersonID`, c.`ForUserID`,
        c.`ClassName`, c.`SchoolName`, c.`SchoolYear`, c.`Notes`, c.`IsArchived`,
        IF(c.`ClassID` = g.`LatestClassID`, 1, 0) AS `IsLatest`,
        ROW_NUMBER() OVER (PARTITION BY c.`GroupID` ORDER BY c.`ClassID`) AS `YearIndex`,
        g.`YearCount`,
        -- Whose class: a person (People) -- a member as the family names them -- or,
        -- DB 39, just a name (ForPersonID NULL). ForName is that name unless it is a
        -- member's class, for the screens written before.
        IFNULL(fp.`Name`, c.`ForName`) AS `ForDisplayName`,
        IF(c.`ForUserID` IS NULL, IFNULL(fp.`Name`, c.`ForName`), '') AS `ForName`,
        (SELECT COUNT(*) FROM `SchoolClassmates` sm WHERE sm.`ClassID` = c.`ClassID`) AS `ClassmateCount`,
        (SELECT COUNT(*) FROM `SchoolContacts` sc WHERE sc.`ClassID` = c.`ClassID`) AS `ContactCount`,
        IF(myrole IN (0, 1) OR c.`CreatedByUserID` = _UserID OR c.`ForUserID` = _UserID, 1, 0) AS `CanEdit`
    FROM `SchoolClasses` c
    INNER JOIN (
        SELECT x.`GroupID`, MAX(x.`ClassID`) AS `LatestClassID`, COUNT(*) AS `YearCount`
            FROM `SchoolClasses` x WHERE x.`HouseholdID` = _HouseholdID
            GROUP BY x.`GroupID`
    ) g ON g.`GroupID` = c.`GroupID`
    LEFT JOIN `People` fp ON fp.`PersonID` = c.`ForPersonID` AND fp.`IsDeleted` = 0
    WHERE c.`HouseholdID` = _HouseholdID
    ORDER BY c.`IsArchived`, `ForDisplayName`, c.`SchoolYear` DESC, c.`ClassName`, c.`ClassID`;

    -- DB 42: one row per group, as the overview shows it -- its latest year. A group
    -- has ended when that year is archived.
    SELECT 'groups' AS _set,
        g.`GroupID`, g.`LatestClassID`, g.`YearCount`, l.`IsArchived`
    FROM (
        SELECT x.`GroupID`, MAX(x.`ClassID`) AS `LatestClassID`, COUNT(*) AS `YearCount`
            FROM `SchoolClasses` x WHERE x.`HouseholdID` = _HouseholdID
            GROUP BY x.`GroupID`
    ) g
    INNER JOIN `SchoolClasses` l ON l.`ClassID` = g.`LatestClassID`
    ORDER BY l.`IsArchived`, g.`GroupID`;

    -- In the order a parent looks for them: the class teacher first, the office last.
    -- DB 36: name, phone and e-mail are the person's.
    SELECT 'contacts' AS _set,
        sc.`ContactID`, sc.`ClassID`, sc.`Role`, sc.`PersonID`, p.`Name`, sc.`Label`,
        p.`Phone`, p.`Email`, sc.`IsEmergency`
    FROM `SchoolContacts` sc
    INNER JOIN `People` p ON p.`PersonID` = sc.`PersonID`
    WHERE sc.`HouseholdID` = _HouseholdID
    ORDER BY sc.`ClassID`, FIELD(sc.`Role`, 'class_teacher', 'educator', 'teacher', 'after_school',
        'pedagogue', 'psychologist', 'principal', 'nurse', 'office', 'other'), p.`Name`, sc.`ContactID`;

    -- DB 39: a classmate is a person (PersonID) or just a name (PersonID NULL). Linked,
    -- the name and notes shown are the person's, so a rename in People shows here.
    SELECT 'classmates' AS _set,
        sm.`ClassmateID`, sm.`ClassID`, sm.`PersonID`,
        IFNULL(p.`Name`, sm.`Name`) AS `ChildName`,
        IFNULL(p.`Notes`, sm.`Notes`) AS `Notes`
    FROM `SchoolClassmates` sm
    LEFT JOIN `People` p ON p.`PersonID` = sm.`PersonID` AND p.`IsDeleted` = 0
    WHERE sm.`HouseholdID` = _HouseholdID
    ORDER BY sm.`ClassID`, `ChildName`, sm.`ClassmateID`;

    -- DB 39: every parent of every classmate (SchoolClassmateParents), in the order the
    -- form lists them; name-only or linked, as the classmates.
    SELECT 'parents' AS _set,
        cp.`ParentID`, cp.`ClassmateID`, cp.`PersonID`,
        IFNULL(pp.`Name`, cp.`Name`) AS `Name`,
        IFNULL(pp.`Phone`, cp.`Phone`) AS `Phone`,
        cp.`SortOrder`
    FROM `SchoolClassmateParents` cp
    LEFT JOIN `People` pp ON pp.`PersonID` = cp.`PersonID` AND pp.`IsDeleted` = 0
    WHERE cp.`HouseholdID` = _HouseholdID
    ORDER BY cp.`ClassmateID`, cp.`SortOrder`, cp.`ParentID`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
