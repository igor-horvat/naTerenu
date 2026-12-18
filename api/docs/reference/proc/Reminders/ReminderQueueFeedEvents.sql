USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedEvents`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedEvents`(
    -- NULL or 0 = every event (the nightly feed). An EventID = just that one, called
    -- by the procs that change what an event owes (EventReminderSet, EventUpdate,
    -- EventSetCalendar), so a reminder set at 10:00 for 11:00 is not left waiting
    -- for tomorrow's nightly run.
    IN _EventID INT UNSIGNED
)
MyProc:BEGIN
    -- Queues every event reminder whose moment falls in the next 48 hours: one row
    -- per occurrence x lead time (EventReminders.MinutesBefore) x recipient.
    --
    -- Until this existed, EventReminders were stored and never sent.
    --
    -- WHO GETS TOLD:
    --   * the attendees, if the event has any; otherwise everybody in the household;
    --   * NEVER anybody but the owner for an event in a PRIVATE calendar -- a push is
    --     not a way round the rule EventsGetRange enforces;
    --   * not a member who switched that calendar off, unless they are an attendee
    --     by name: hiding "Work" should also quiet it, but "you are going" wins;
    --   * only those with push switched on.
    --
    -- TIME. Events hold the wall-clock time the app sent -- local, not UTC, whatever
    -- the column comment says (the app sends what was typed) -- so each recipient's
    -- FireAt is that wall-clock time read in THEIR Users.Timezone and converted to
    -- UTC. Right for a family in one zone, which is the case the app is built for.
    -- Same CONVERT_TZ fallback as the other feeders.
    --
    -- RE-ARMING. Changing an event's reminders or time cancels what was queued
    -- (Status 4), and a cancelled row keeps its unique key -- so INSERT IGNORE would
    -- silently skip a reminder that is owed again (30 minutes, edited to "30 minutes
    -- and a day": the 30 is lost). A row that is owed and was cancelled is therefore
    -- set back to pending. Only what this run computes as owed is touched, so a
    -- reminder cancelled because the time moved, the member left or the event went
    -- stays cancelled.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myevent INT UNSIGNED DEFAULT 0;

    SET myevent = IFNULL(_EventID, 0);

    -- 28 days is the longest lead (EventReminderSet caps it), plus the 48-hour window.
    CALL `EventOccurrencesFill`(0, myevent, DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 31 DAY));

    INSERT INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT `Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel` FROM (
        SELECT
            'event' AS `Kind`,
            e.`EventID` AS `RefID`,
            e.`HouseholdID`,
            hm.`UserID`,
            IFNULL(
                CONVERT_TZ(
                    DATE_SUB(o.`OccurStart`, INTERVAL r.`MinutesBefore` MINUTE),
                    IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`), 'UTC'),
                DATE_SUB(DATE_SUB(o.`OccurStart`, INTERVAL r.`MinutesBefore` MINUTE),
                         INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)
            ) AS `FireAt`,
            r.`Channel`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID` AND e.`IsDeleted` = 0
        INNER JOIN `Calendars` c ON c.`CalendarID` = e.`CalendarID` AND c.`IsDeleted` = 0
        INNER JOIN `Households` h ON h.`HouseholdID` = e.`HouseholdID` AND h.`IsDeleted` = 0
        INNER JOIN `EventReminders` r ON r.`EventID` = e.`EventID`
        INNER JOIN `HouseholdMembers` hm
            ON hm.`HouseholdID` = e.`HouseholdID`
           -- Private: the owner and nobody else.
           AND (c.`Visibility` = 'household' OR c.`OwnerUserID` = hm.`UserID`)
        INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
        INNER JOIN `UserSettings` s ON s.`UserID` = hm.`UserID` AND s.`PushNotifications` = 1
        LEFT JOIN `EventAttendees` me
            ON me.`EventID` = e.`EventID` AND me.`UserID` = hm.`UserID`
        WHERE
            -- Attendees if there are any, otherwise the whole household.
            (me.`UserID` IS NOT NULL
             OR NOT EXISTS (SELECT 1 FROM `EventAttendees` a WHERE a.`EventID` = e.`EventID`))
            -- A calendar switched off is quiet too, unless they are named on the event.
            AND (me.`UserID` IS NOT NULL
                 OR NOT EXISTS (SELECT 1 FROM `UserCalendarPrefs` p
                                 WHERE p.`UserID` = hm.`UserID` AND p.`CalendarID` = c.`CalendarID`
                                   AND p.`IsVisible` = 0))
    ) AS owed
    WHERE owed.`FireAt` BETWEEN UTC_TIMESTAMP() AND DATE_ADD(UTC_TIMESTAMP(), INTERVAL 48 HOUR)
    -- Owed again after a cancel: back to pending. ClaimToken is assigned first, while
    -- `Status` still holds the old value (MySQL applies these left to right).
    ON DUPLICATE KEY UPDATE
        `ClaimToken` = IF(`Status` = 4, NULL, `ClaimToken`),
        `Status`     = IF(`Status` = 4, 0, `Status`);

    DROP TEMPORARY TABLE IF EXISTS `tmpEventOcc`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
