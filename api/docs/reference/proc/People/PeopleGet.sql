USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PeopleGet`;
DELIMITER $$
CREATE PROCEDURE `PeopleGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. Everybody the family knows, in one call (the SchoolGet shape):
    --   'people'    -- every live person, with their birthday when they have one
    --   'relations' -- parent / partner / sibling ties between them
    --   'uses'      -- where each person appears: the classes they are in (DB 39: as a
    --                  classmate or a classmate's parent, when linked) or that are
    --                  for them, the exchanges they take part in, the medications they
    --                  take. A PRIVATE medication someone else keeps is not listed:
    --                  the private-medication rule holds here too.
    -- A read: never gated on a module -- People are core.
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

    SELECT 'people' AS _set,
        p.`PersonID`, p.`HouseholdID`, p.`UserID`, p.`Name`, p.`Circle`, p.`RelationLabel`,
        DATE_FORMAT(p.`BirthDate`, '%Y-%m-%d') AS `BirthDate`, p.`YearKnown`,
        p.`Phone`, p.`Email`, p.`Notes`, p.`PhotoUrl`, p.`CreatedByUserID`,
        -- A member NOW (a former member keeps UserID, so the old exchanges still add up).
        IF(hm.`UserID` IS NULL, 0, 1) AS `IsMember`,
        hm.`Role` AS `MemberRole`,
        IF(p.`UserID` = _UserID, 1, 0) AS `IsMe`,
        b.`BirthdayID`, b.`Remind`, b.`ReminderDaysBefore`,
        CASE WHEN p.`BirthDate` IS NULL THEN NULL ELSE
            DATE_FORMAT(DATE_ADD(p.`BirthDate`, INTERVAL
                (YEAR(CURDATE()) - YEAR(p.`BirthDate`)
                 + IF(DATE_FORMAT(p.`BirthDate`, '%m%d') < DATE_FORMAT(CURDATE(), '%m%d'), 1, 0))
                YEAR), '%Y-%m-%d') END AS `NextBirthday`,
        CASE WHEN p.`BirthDate` IS NOT NULL AND p.`YearKnown` = 1 THEN
            YEAR(CURDATE()) - YEAR(p.`BirthDate`)
            + IF(DATE_FORMAT(p.`BirthDate`, '%m%d') < DATE_FORMAT(CURDATE(), '%m%d'), 1, 0)
        ELSE NULL END AS `TurningAge`,
        -- The procs decide; the client only obeys (PersonAccess).
        IF(myrole IN (0, 1) OR p.`CreatedByUserID` = _UserID OR p.`UserID` = _UserID, 1, 0) AS `CanEdit`
    FROM `People` p
    LEFT JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = p.`HouseholdID` AND hm.`UserID` = p.`UserID`
    LEFT JOIN `Birthdays` b ON b.`PersonID` = p.`PersonID` AND b.`IsDeleted` = 0
    WHERE p.`HouseholdID` = _HouseholdID AND p.`IsDeleted` = 0
    -- The family first, then by name.
    ORDER BY hm.`UserID` IS NULL, p.`Name`, p.`PersonID`;

    SELECT 'relations' AS _set,
        r.`RelationID`, r.`PersonID`, r.`RelatedPersonID`, r.`Kind`
    FROM `PersonRelations` r
    INNER JOIN `People` a ON a.`PersonID` = r.`PersonID` AND a.`IsDeleted` = 0
    INNER JOIN `People` z ON z.`PersonID` = r.`RelatedPersonID` AND z.`IsDeleted` = 0
    WHERE r.`HouseholdID` = _HouseholdID
    ORDER BY r.`RelationID`;

    SELECT 'uses' AS _set, u.* FROM (
        SELECT c.`ForPersonID` AS `PersonID`, 'class' AS `Kind`, c.`ClassID` AS `RefID`,
               c.`ClassName` AS `Label`, c.`IsArchived` AS `IsArchived`
            FROM `SchoolClasses` c WHERE c.`HouseholdID` = _HouseholdID AND c.`ForPersonID` IS NOT NULL
        UNION ALL
        -- DB 39: only the classmates and parents LINKED to a person (name-only rows are nobody's).
        SELECT sm.`PersonID`, 'classmate', c.`ClassID`, c.`ClassName`, c.`IsArchived`
            FROM `SchoolClassmates` sm INNER JOIN `SchoolClasses` c ON c.`ClassID` = sm.`ClassID`
            WHERE sm.`HouseholdID` = _HouseholdID AND sm.`PersonID` IS NOT NULL
        UNION ALL
        -- (DISTINCT: the mum of two siblings in one class is listed once.)
        SELECT DISTINCT cp.`PersonID`, 'parent', c.`ClassID`, c.`ClassName`, c.`IsArchived`
            FROM `SchoolClassmateParents` cp
            INNER JOIN `SchoolClassmates` sm ON sm.`ClassmateID` = cp.`ClassmateID`
            INNER JOIN `SchoolClasses` c ON c.`ClassID` = sm.`ClassID`
            WHERE cp.`HouseholdID` = _HouseholdID AND cp.`PersonID` IS NOT NULL
        UNION ALL
        SELECT sc.`PersonID`, 'contact', c.`ClassID`, c.`ClassName`, c.`IsArchived`
            FROM `SchoolContacts` sc INNER JOIN `SchoolClasses` c ON c.`ClassID` = sc.`ClassID`
            WHERE sc.`HouseholdID` = _HouseholdID
        UNION ALL
        SELECT sp.`PersonID`, 'santa', e.`ExchangeID`, e.`Title`, IF(e.`Status` = 'revealed', 1, 0)
            FROM `SantaParticipants` sp INNER JOIN `SantaExchanges` e ON e.`ExchangeID` = sp.`ExchangeID`
            WHERE e.`HouseholdID` = _HouseholdID
        UNION ALL
        SELECT m.`ForPersonID`, 'medication', m.`MedicationID`, m.`Name`, m.`IsArchived`
            FROM `Medications` m
            WHERE m.`HouseholdID` = _HouseholdID
              AND (m.`Visibility` = 'household' OR m.`CreatedByUserID` = _UserID OR m.`ForUserID` = _UserID)
    ) u
    ORDER BY u.`PersonID`, u.`IsArchived`, u.`Kind`, u.`Label`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
