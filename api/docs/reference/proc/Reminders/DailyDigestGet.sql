USE `weAndMe`;
DROP PROCEDURE IF EXISTS `DailyDigestGet`;
DELIMITER $$
CREATE PROCEDURE `DailyDigestGet`(
    IN _UserID      INT UNSIGNED,
    IN _HouseholdID INT UNSIGNED,
    IN _Today       DATE
)
MyProc:BEGIN
    -- Everything one person's 07:00 agenda contains.
    --
    -- ONLY MODULES THEY ACTUALLY OWN. This is the first place entitlement is read
    -- outside a request handler, and getting it wrong would be the worst kind of
    -- leak: a daily email advertising the contents of a module by listing it.
    -- Each section is guarded by its own ModuleQuotaCheck, and a section for a
    -- module that is off comes back empty rather than being omitted, so the caller
    -- always reads the same number of result sets.
    --
    -- Sets, in order: 0 habits due today, 1 birthdays this week, 2 bills owed this
    -- week or already overdue, 3 home inventory due this week. Events and todos join as their phases land -- each one appends a set, never inserts in
    -- the middle, because the caller reads them positionally and an empty set is
    -- dropped by runProcedure before it ever gets there.
    DECLARE mycode      INT DEFAULT 0;
    DECLARE myday       DATE;
    DECLARE myenabled   TINYINT DEFAULT 0;
    DECLARE myallowed   TINYINT DEFAULT 0;
    DECLARE myhabits    TINYINT DEFAULT 0;
    DECLARE mybirthdays TINYINT DEFAULT 0;
    DECLARE mybills     TINYINT DEFAULT 0;
    DECLARE myinventory TINYINT DEFAULT 0;
    DECLARE myrole      INT DEFAULT -1;

    SET myday = IFNULL(_Today, CURDATE());

    CALL `ModuleQuotaCheck`(_UserID, 0, 'habits', myenabled, myallowed);
    -- Owned OR inside the free allowance: the free tier gets a digest of what it
    -- is allowed to have. A digest that only ever arrives for paying users teaches
    -- everyone else that the app does nothing.
    SET myhabits = IF(myenabled = 1 OR myallowed = 1, 1, 0);

    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'birthdays', myenabled, myallowed);
    SET mybirthdays = IF(myenabled = 1 OR myallowed = 1, 1, 0);

    -- Bills: the module, AND not a child -- a child never sees bills, digest or not.
    SELECT hm.`Role` INTO myrole FROM `HouseholdMembers` hm
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID LIMIT 1;
    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'bills', myenabled, myallowed);
    SET mybills = IF((myenabled = 1 OR myallowed = 1) AND myrole IN (0, 1), 1, 0);

    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'inventory', myenabled, myallowed);
    SET myinventory = IF(myenabled = 1 OR myallowed = 1, 1, 0);

    -- Set 0 -- habits due today, and whether they are already done.
    SELECT
        h.`HabitID`, h.`Title`, h.`Kind`, h.`TargetPerDay`, h.`Icon`, h.`Colour`,
        CASE
            WHEN h.`Kind` = 'do'
                THEN IF(e.`Count` IS NOT NULL AND e.`Count` >= h.`TargetPerDay`, 1, 0)
            ELSE IF(e.`Count` IS NULL OR e.`Count` = 0, 1, 0)
        END AS `TodayOk`
    FROM `Habits` h
    LEFT JOIN `HabitEntries` e
        ON e.`HabitID` = h.`HabitID` AND e.`EntryDate` = myday
    WHERE myhabits = 1
      AND h.`UserID` = _UserID
      AND h.`IsArchived` = 0
      AND CASE h.`Schedule`
            WHEN 'daily'    THEN 1
            WHEN 'weekdays' THEN IF(WEEKDAY(myday) <= 4, 1, 0)
            WHEN 'custom'   THEN IF((h.`CustomDays` & (1 << WEEKDAY(myday))) > 0, 1, 0)
            ELSE 1
          END = 1
    ORDER BY h.`SortOrder`;

    -- Set 1 -- birthdays inside the next seven days.
    SELECT * FROM (
        SELECT
            b.`BirthdayID`, p.`PersonID`, p.`Name`, p.`YearKnown`, p.`RelationLabel` AS `RelationType`,
            DATE_ADD(p.`BirthDate`, INTERVAL
                (YEAR(myday) - YEAR(p.`BirthDate`)
                 + IF(DATE_FORMAT(p.`BirthDate`, '%m%d') < DATE_FORMAT(myday, '%m%d'), 1, 0))
                YEAR) AS `NextOccurrence`,
            CASE WHEN p.`YearKnown` = 1 THEN
                YEAR(myday) - YEAR(p.`BirthDate`)
                + IF(DATE_FORMAT(p.`BirthDate`, '%m%d') < DATE_FORMAT(myday, '%m%d'), 1, 0)
            ELSE NULL END AS `TurningAge`
        FROM `Birthdays` b
        -- DB 36: the date is the person's; only a followed birthday is news.
        INNER JOIN `People` p ON p.`PersonID` = b.`PersonID` AND p.`IsDeleted` = 0 AND p.`BirthDate` IS NOT NULL
        WHERE mybirthdays = 1
          AND b.`Remind` = 1
          AND b.`HouseholdID` = _HouseholdID
          AND b.`IsDeleted` = 0
    ) AS upcoming
    WHERE `NextOccurrence` BETWEEN myday AND DATE_ADD(myday, INTERVAL 7 DAY)
    ORDER BY `NextOccurrence`;

    -- Set 2 -- bills not yet paid that fall due inside the next seven days, and any
    -- already overdue: an unpaid bill from last week is the one most worth saying.
    SELECT
        b.`BillID`, b.`Title`, b.`Amount`, b.`Currency`, b.`DueDate`, b.`AssignedToUserID`,
        IF(b.`DueDate` < myday, 1, 0) AS `IsOverdue`
    FROM `Bills` b
    WHERE mybills = 1
      AND b.`HouseholdID` = _HouseholdID
      AND b.`IsArchived` = 0
      AND b.`DueDate` <= DATE_ADD(myday, INTERVAL 7 DAY)
      AND NOT EXISTS (SELECT 1 FROM `BillPayments` p
                       WHERE p.`BillID` = b.`BillID` AND p.`PeriodDate` = b.`DueDate`)
    ORDER BY b.`DueDate`, b.`Title`;

    -- Set 3 -- home inventory due this week (Phase W): services due within seven days or
    -- overdue, warranties ending within seven days. Live, not disposed items.
    SELECT `Kind`, `ItemID`, `ItemName`, `Title`, `DueDate` FROM (
        SELECT 'service' AS `Kind`, i.`ItemID`, i.`Name` AS `ItemName`, s.`Title`, s.`NextDue` AS `DueDate`
            FROM `InventoryServices` s
            INNER JOIN `InventoryItems` i ON i.`ItemID` = s.`ItemID` AND i.`IsDeleted` = 0 AND i.`DisposedAt` IS NULL
            WHERE myinventory = 1 AND s.`HouseholdID` = _HouseholdID AND s.`IsActive` = 1
              AND s.`NextDue` <= DATE_ADD(myday, INTERVAL 7 DAY)
        UNION ALL
        SELECT 'warranty', i.`ItemID`, i.`Name`, i.`Name`, (CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END)
            FROM `InventoryItems` i
            WHERE myinventory = 1 AND i.`HouseholdID` = _HouseholdID AND i.`IsDeleted` = 0 AND i.`DisposedAt` IS NULL
              AND (CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END) BETWEEN myday AND DATE_ADD(myday, INTERVAL 7 DAY)
    ) AS inv
    ORDER BY `DueDate`, `ItemName`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
