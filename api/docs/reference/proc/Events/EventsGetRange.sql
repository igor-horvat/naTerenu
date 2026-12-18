USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventsGetRange`;
DELIMITER $$
CREATE PROCEDURE `EventsGetRange`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _From        DATE,
    IN _To          DATE,
    -- Since E2. Comma-separated CalendarIDs. NULL or '' = the combined view: every
    -- calendar the caller can see AND has not switched off (UserCalendarPrefs). A
    -- list = exactly those, switches ignored -- but never one the caller cannot see.
    IN _CalendarIDs VARCHAR(255)
)
MyProc:BEGIN
    -- THE ONE PROCEDURE BEHIND ALL FOUR VIEWS. Agenda asks for a few days, week
    -- for seven, month for a month, the year heat grid for 366 -- same call, same
    -- shape, different window. Four view-specific procs would be four places for
    -- the recurrence rules to drift apart.
    --
    -- BIRTHDAYS AND BILLS ARE READ IN, NOT COPIED. They come back in the same
    -- result set with Source = 'birthday' or 'bill' and a negative RefID-derived
    -- id, so the year view shows the whole family's load at once without a single
    -- duplicated row. Duplicating them into Events would mean two places to edit
    -- and two places to delete, and they would disagree within a week.
    --
    -- Only sources the household can actually USE are included: a household with
    -- no bills module does not get its bills drawn on the calendar, because from
    -- inside the app those bills do not exist to be drawn.
    --
    -- Recurrence is expanded here and never materialised, exactly as in
    -- BillsGetByMonth. A weekly event running for two years is one row.
    --
    -- PRIVATE CALENDARS ARE FILTERED HERE, IN SQL (E2). Another member's private
    -- calendar never leaves the database; a client-side filter would ship those
    -- events to every phone in the house. Birthdays and bills are not calendars --
    -- the client shows them as pseudo-calendars and filters them itself.
    --
    -- DB 55: A CAR'S SERVICE DUE DAYS too (Source = 'car', RefID = the CarID), from
    -- CarServiceDueFill, only with the cars module.
    --
    -- DAYS OFF (DB 52) ARE READ IN THE SAME WAY, Source = 'dayoff', `Kind` saying which
    -- (school / public / vacation / sick) and their people in the attendee columns. Core,
    -- so never gated by a module, and filtered here by the private-calendar rule: another
    -- member's private vacation never leaves the database. A country's public holidays
    -- are not here -- the app works them out (utils/publicHolidays.ts).
    DECLARE mycode      INT DEFAULT 0;
    DECLARE myrole      INT DEFAULT -1;
    DECLARE myfrom      DATE;
    DECLARE myto        DATE;
    DECLARE myenabled   TINYINT DEFAULT 0;
    DECLARE myallowed   TINYINT DEFAULT 0;
    DECLARE mycalendar  TINYINT DEFAULT 0;
    DECLARE mybirthdays TINYINT DEFAULT 0;
    DECLARE mybills     TINYINT DEFAULT 0;
    DECLARE myinventory TINYINT DEFAULT 0;
    DECLARE mycars      TINYINT DEFAULT 0;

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

    SET myfrom = IFNULL(_From, CURDATE());
    SET myto   = IFNULL(_To, DATE_ADD(myfrom, INTERVAL 31 DAY));

    -- A year view is 366 days; anything past that is a client bug or an attempt to
    -- read the whole table, and 64 expansion steps would not cover it anyway.
    IF DATEDIFF(myto, myfrom) > 400 OR DATEDIFF(myto, myfrom) < 0 THEN
        SET mycode = 103901;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'calendar', myenabled, myallowed);
    SET mycalendar = IF(myenabled = 1 OR myallowed = 1, 1, 0);
    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'inventory', myenabled, myallowed);
    SET myinventory = IF(myenabled = 1 OR myallowed = 1, 1, 0);
    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'cars', myenabled, myallowed);
    SET mycars = IF(myenabled = 1 OR myallowed = 1, 1, 0);
    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'birthdays', myenabled, myallowed);
    SET mybirthdays = IF(myenabled = 1 OR myallowed = 1, 1, 0);
    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'bills', myenabled, myallowed);
    -- A child never sees bills, module or no module.
    SET mybills = IF((myenabled = 1 OR myallowed = 1) AND myrole <> 2, 1, 0);

    DROP TEMPORARY TABLE IF EXISTS `tmpCalendar`;
    CREATE TEMPORARY TABLE `tmpCalendar` (
        `Source`     varchar(10) NOT NULL,
        `RefID`      int(11) UNSIGNED NOT NULL,
        `OccurStart` datetime NOT NULL,
        `OccurEnd`   datetime NOT NULL,
        `IsAllDay`   tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `Title`      varchar(200) NOT NULL,
        `Colour`     char(7) NOT NULL DEFAULT '',
        `Location`   varchar(200) NOT NULL DEFAULT '',
        `CalendarID` int(11) UNSIGNED NOT NULL DEFAULT 0,
        -- DB 52: a day off's kind and notes; '' for everything else.
        `Kind`       varchar(10) NOT NULL DEFAULT '',
        `Notes`      varchar(500) NOT NULL DEFAULT '',
        -- DB 52: 1 = a private day off (only the caller can be reading it).
        `IsPrivate`  tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        KEY `IDX_tmpCalendar_Start` (`OccurStart`)
    ) ENGINE=MEMORY;

    IF mycalendar = 1 THEN
        -- Recurrence is expanded in ONE place, shared with the reminder feeder.
        CALL `EventOccurrencesFill`(_HouseholdID, 0, myfrom, myto);

        INSERT INTO `tmpCalendar`
            (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`, `CalendarID`)
        SELECT
            'event', e.`EventID`, o.`OccurStart`, o.`OccurEnd`, e.`IsAllDay`, e.`Title`,
            -- The event's own colour wins; '' means its calendar's.
            IF(e.`Colour` = '', cal.`Colour`, e.`Colour`),
            e.`Location`, e.`CalendarID`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        -- Private calendars of other members never leave the database.
        INNER JOIN `Calendars` cal
            ON cal.`CalendarID` = e.`CalendarID` AND cal.`IsDeleted` = 0
           AND (cal.`Visibility` = 'household' OR cal.`OwnerUserID` = _UserID)
        WHERE (
                (IFNULL(_CalendarIDs, '') = ''
                 AND NOT EXISTS (SELECT 1 FROM `UserCalendarPrefs` p
                                  WHERE p.`UserID` = _UserID AND p.`CalendarID` = e.`CalendarID`
                                    AND p.`IsVisible` = 0))
             OR (IFNULL(_CalendarIDs, '') <> '' AND FIND_IN_SET(e.`CalendarID`, _CalendarIDs) > 0)
        );

        DROP TEMPORARY TABLE IF EXISTS `tmpEventOcc`;
    END IF;

    IF mybirthdays = 1 THEN
        -- Read in as all-day entries. The year they turn is not computed here --
        -- the client has the birth date and the occurrence and can say it better.
        INSERT INTO `tmpCalendar`
            (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`)
        SELECT 'birthday', b.`BirthdayID`,
               TIMESTAMP(x.`Occ`, '00:00:00'), TIMESTAMP(x.`Occ`, '23:59:00'),
               1, p.`Name`, '', ''
        FROM `Birthdays` b
        -- DB 36: name and date are the person's; only a followed birthday is on the
        -- calendar (a whole class of known ones would bury it).
        INNER JOIN `People` p ON p.`PersonID` = b.`PersonID`
        INNER JOIN (
            SELECT b2.`BirthdayID`,
                   DATE_ADD(p2.`BirthDate`, INTERVAL
                       (YEAR(myfrom) - YEAR(p2.`BirthDate`) + n.`y`) YEAR) AS `Occ`
            FROM `Birthdays` b2
            INNER JOIN `People` p2 ON p2.`PersonID` = b2.`PersonID` AND p2.`IsDeleted` = 0 AND p2.`BirthDate` IS NOT NULL
            -- A window may straddle a new year, so both this year's and next
            -- year's occurrence have to be considered.
            CROSS JOIN (SELECT 0 AS `y` UNION ALL SELECT 1) n
            WHERE b2.`HouseholdID` = _HouseholdID AND b2.`IsDeleted` = 0 AND b2.`Remind` = 1
        ) x ON x.`BirthdayID` = b.`BirthdayID`
        WHERE x.`Occ` BETWEEN myfrom AND myto;
    END IF;

    IF myinventory = 1 THEN
        -- Phase W, read in like bills (decision 2): a warranty's last day (Title = the
        -- item) and each active service's NEXT due date (Title = the service). Never
        -- copied into Events; live, not disposed items only. RefID is the ItemID either
        -- way -- the client opens the item, not the date.
        INSERT INTO `tmpCalendar`
            (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`)
        SELECT 'inventory', i.`ItemID`, TIMESTAMP((CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END), '00:00:00'), TIMESTAMP((CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END), '23:59:00'),
               1, i.`Name`, '', ''
        FROM `InventoryItems` i
        WHERE i.`HouseholdID` = _HouseholdID AND i.`IsDeleted` = 0 AND i.`DisposedAt` IS NULL
          AND (CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END) BETWEEN myfrom AND myto;

        INSERT INTO `tmpCalendar`
            (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`)
        SELECT 'inventory', i.`ItemID`, TIMESTAMP(s.`NextDue`, '00:00:00'), TIMESTAMP(s.`NextDue`, '23:59:00'),
               1, s.`Title`, '', ''
        FROM `InventoryServices` s
        INNER JOIN `InventoryItems` i ON i.`ItemID` = s.`ItemID` AND i.`IsDeleted` = 0 AND i.`DisposedAt` IS NULL
        WHERE s.`HouseholdID` = _HouseholdID AND s.`IsActive` = 1
          AND s.`NextDue` BETWEEN myfrom AND myto;
    END IF;

    IF mycars = 1 THEN
        -- DB 55, read in like inventory: each active schedule item's due day of a car in
        -- use -- the sooner of its date and the day its km is likely reached, as
        -- CarServiceDueFill works it out (the screen and the reminder read the same).
        -- Title = "<service> - <car>"; RefID is the CarID: the client opens the car.
        CALL `CarServiceDueFill`(_HouseholdID, 0);
        INSERT INTO `tmpCalendar`
            (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`)
        SELECT 'car', d.`CarID`, TIMESTAMP(d.`DueDate`, '00:00:00'), TIMESTAMP(d.`DueDate`, '23:59:00'),
               1, LEFT(CONCAT(d.`Title`, ' - ', d.`CarName`), 200), '', ''
        FROM `tmpCarServiceDue` d
        WHERE d.`IsActive` = 1 AND d.`Suspended` = 0 AND d.`DueDate` IS NOT NULL
          AND d.`DueDate` BETWEEN myfrom AND myto;
        DROP TEMPORARY TABLE IF EXISTS `tmpCarServiceDue`;
        DROP TEMPORARY TABLE IF EXISTS `tmpCarKm`;
    END IF;

    IF mybills = 1 THEN
        -- Only the CURRENT due date, not an expansion. A calendar showing every
        -- future instalment of the rent for a year is a calendar nobody can read;
        -- the monthly bills view is where that question belongs.
        INSERT INTO `tmpCalendar`
            (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`)
        SELECT 'bill', b.`BillID`,
               TIMESTAMP(b.`DueDate`, '00:00:00'), TIMESTAMP(b.`DueDate`, '23:59:00'),
               1, b.`Title`, '', ''
        FROM `Bills` b
        WHERE b.`HouseholdID` = _HouseholdID
          AND b.`IsArchived` = 0
          AND b.`DueDate` BETWEEN myfrom AND myto;
    END IF;

    -- DB 52: days off, whole days from the first to the last. Not gated (core).
    INSERT INTO `tmpCalendar`
        (`Source`, `RefID`, `OccurStart`, `OccurEnd`, `IsAllDay`, `Title`, `Colour`, `Location`, `Kind`, `Notes`, `IsPrivate`)
    SELECT 'dayoff', d.`DayOffID`,
           TIMESTAMP(d.`StartDate`, '00:00:00'), TIMESTAMP(d.`EndDate`, '23:59:00'),
           1, d.`Title`, '', '', d.`Kind`, d.`Notes`, IF(d.`Visibility` = 'private', 1, 0)
    FROM `DaysOff` d
    WHERE d.`HouseholdID` = _HouseholdID
      AND (d.`Visibility` = 'household' OR d.`CreatedByUserID` = _UserID)
      AND d.`StartDate` <= myto AND d.`EndDate` >= myfrom
      -- Named for people who are all deleted from People = nobody's (DaysOffGet's rule).
      AND (NOT EXISTS (SELECT 1 FROM `DayOffPeople` x WHERE x.`DayOffID` = d.`DayOffID`)
           OR EXISTS (SELECT 1 FROM `DayOffPeople` x
                       INNER JOIN `People` xp ON xp.`PersonID` = x.`PersonID` AND xp.`IsDeleted` = 0
                       WHERE x.`DayOffID` = d.`DayOffID`));

    -- Set 0 -- everything in the window, one shape, ordered by when it happens.
    SELECT
        c.`Source`, c.`RefID`, c.`OccurStart`, c.`OccurEnd`, c.`IsAllDay`,
        c.`Title`, c.`Colour`, c.`Location`,
        -- 0 for a birthday or a bill: they belong to no calendar.
        c.`CalendarID`,
        -- Attendees as a comma list rather than a second result set: the caller
        -- would otherwise have to stitch two sets together by id, and an empty
        -- second set is dropped on the way out anyway.
        -- DB 45: a person named on the event who has an account by now is a member
        -- here too; the client drops a repeated id.
        CONCAT_WS(',',
            (SELECT GROUP_CONCAT(a.`UserID` ORDER BY a.`UserID`)
               FROM `EventAttendees` a
              WHERE c.`Source` = 'event' AND a.`EventID` = c.`RefID`),
            (SELECT GROUP_CONCAT(p.`UserID` ORDER BY p.`UserID`)
               FROM `EventPersonAttendees` ep
               INNER JOIN `People` p ON p.`PersonID` = ep.`PersonID` AND p.`IsDeleted` = 0
              WHERE c.`Source` = 'event' AND ep.`EventID` = c.`RefID` AND p.`UserID` IS NOT NULL),
            -- DB 52: a day off's members.
            (SELECT GROUP_CONCAT(p.`UserID` ORDER BY p.`UserID`)
               FROM `DayOffPeople` dp
               INNER JOIN `People` p ON p.`PersonID` = dp.`PersonID` AND p.`IsDeleted` = 0
              WHERE c.`Source` = 'dayoff' AND dp.`DayOffID` = c.`RefID` AND p.`UserID` IS NOT NULL)
        ) AS `AttendeeIDs`,
        -- DB 45: People without an account (a child with no phone), so the Day, Week
        -- and Month views can draw their events in their own colour. A deleted person
        -- is left out: the event is then the family's, as it reads in the agenda.
        CONCAT_WS(',',
            (SELECT GROUP_CONCAT(p.`PersonID` ORDER BY p.`PersonID`)
               FROM `EventPersonAttendees` ep
               INNER JOIN `People` p ON p.`PersonID` = ep.`PersonID` AND p.`IsDeleted` = 0
              WHERE c.`Source` = 'event' AND ep.`EventID` = c.`RefID` AND p.`UserID` IS NULL),
            -- DB 52: a day off's people without an account (a child with no phone).
            (SELECT GROUP_CONCAT(p.`PersonID` ORDER BY p.`PersonID`)
               FROM `DayOffPeople` dp
               INNER JOIN `People` p ON p.`PersonID` = dp.`PersonID` AND p.`IsDeleted` = 0
              WHERE c.`Source` = 'dayoff' AND dp.`DayOffID` = c.`RefID` AND p.`UserID` IS NULL)
        ) AS `AttendeePersonIDs`,
        -- DB 52: a day off's kind ('school' / 'public' / 'vacation' / 'sick'), notes and
        -- whether it is private.
        c.`Kind`, c.`Notes`, c.`IsPrivate`
    FROM `tmpCalendar` c
    ORDER BY c.`OccurStart`, c.`Source`, c.`RefID`;

    DROP TEMPORARY TABLE IF EXISTS `tmpCalendar`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
