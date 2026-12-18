USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventUpdate`;
DELIMITER $$
CREATE PROCEDURE `EventUpdate`(
    IN _EventID         INT UNSIGNED,
    IN _UserID          INT UNSIGNED,
    IN _Title           VARCHAR(120),
    IN _StartsAt        DATETIME,
    IN _EndsAt          DATETIME,
    IN _IsAllDay        TINYINT UNSIGNED,
    IN _Location        VARCHAR(200),
    IN _Notes           VARCHAR(1000),
    IN _Recurrence      VARCHAR(10),
    IN _RecurrenceUntil DATE,
    IN _Colour          CHAR(7),
    IN _AttendeeIDs     VARCHAR(255),
    -- Since E2. NULL keeps the event where it is.
    IN _CalendarID      INT UNSIGNED,
    -- DB 45. People without an account. NULL KEEPS them (a client from before DB 45
    -- does not know they exist and must not wipe them); '' clears them.
    IN _AttendeePersonIDs VARCHAR(255)
)
MyProc:BEGIN
    -- Editing a recurring event changes EVERY occurrence, past and future. There
    -- is no "this one only" and no exception table, by decision: per-occurrence
    -- overrides need an exceptions table, an "edited from here" rule and a UI to
    -- explain all three, and none of it belongs in a family organiser's first
    -- calendar. Moving one instance of a weekly thing is a separate one-off event
    -- and a shortened recurrence.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myrole     INT DEFAULT -1;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mycalendar INT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    -- An event in somebody else's PRIVATE calendar is "not found" (since E2): without
    -- the join, any member could change or delete it by guessing its id.
    SELECT e.`HouseholdID` INTO myhouseid
        FROM `Events` e
        INNER JOIN `Calendars` c ON c.`CalendarID` = e.`CalendarID`
        WHERE e.`EventID` = _EventID AND e.`IsDeleted` = 0
          AND (c.`Visibility` = 'household' OR c.`OwnerUserID` = _UserID)
        LIMIT 1;
    IF myhouseid = 0 THEN
        SET mycode = 103904;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        WHERE hm.`HouseholdID` = myhouseid AND hm.`UserID` = _UserID LIMIT 1;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'calendar', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        SET mycode = 103301;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _StartsAt IS NOT NULL AND _EndsAt IS NOT NULL AND _EndsAt < _StartsAt THEN
        SET mycode = 103902;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- A named calendar must be one of this household's that the caller can see.
    IF _CalendarID IS NOT NULL THEN
        SELECT c.`CalendarID` INTO mycalendar
            FROM `Calendars` c
            WHERE c.`CalendarID` = _CalendarID AND c.`HouseholdID` = myhouseid AND c.`IsDeleted` = 0
              AND (c.`Visibility` = 'household' OR c.`OwnerUserID` = _UserID)
            LIMIT 1;
        IF mycalendar IS NULL THEN
            SET mycode = 103906;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;

    START TRANSACTION;

    UPDATE `Events`
        SET `Title`           = IFNULL(_Title, `Title`),
            `StartsAt`        = IFNULL(_StartsAt, `StartsAt`),
            `EndsAt`          = IFNULL(_EndsAt, `EndsAt`),
            `IsAllDay`        = IFNULL(_IsAllDay, `IsAllDay`),
            `Location`        = IFNULL(_Location, `Location`),
            `Notes`           = IFNULL(_Notes, `Notes`),
            `Recurrence`      = IFNULL(_Recurrence, `Recurrence`),
            -- NULL is a real value: "repeat for ever".
            `RecurrenceUntil` = _RecurrenceUntil,
            `Colour`          = IFNULL(_Colour, `Colour`),
            `CalendarID`      = IFNULL(mycalendar, `CalendarID`)
        WHERE `EventID` = _EventID;

    -- Attendees are REPLACED, not merged: the client sends the whole list, and a
    -- merge would make removing somebody impossible.
    DELETE FROM `EventAttendees` WHERE `EventID` = _EventID;
    IF _AttendeeIDs IS NOT NULL AND _AttendeeIDs <> '' THEN
        INSERT IGNORE INTO `EventAttendees` (`EventID`, `UserID`)
            SELECT _EventID, hm.`UserID`
            FROM `HouseholdMembers` hm
            WHERE hm.`HouseholdID` = myhouseid
              AND FIND_IN_SET(hm.`UserID`, _AttendeeIDs) > 0;
    END IF;

    IF _AttendeePersonIDs IS NOT NULL THEN
        DELETE FROM `EventPersonAttendees` WHERE `EventID` = _EventID;
        IF _AttendeePersonIDs <> '' THEN
            INSERT IGNORE INTO `EventPersonAttendees` (`EventID`, `PersonID`)
                SELECT _EventID, p.`PersonID`
                FROM `People` p
                WHERE p.`HouseholdID` = myhouseid AND p.`IsDeleted` = 0
                  AND FIND_IN_SET(p.`PersonID`, _AttendeePersonIDs) > 0;
        END IF;
    END IF;

    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 103910;
    ELSE
        COMMIT;
    END IF;

    -- Anything queued about the old time is wrong now. The feeder re-queues from
    -- the new time when it comes inside the window.
    CALL `ReminderQueueCancel`('event', _EventID);
    CALL `ReminderQueueFeedEvents`(_EventID);

    SELECT e.* FROM `Events` e WHERE e.`EventID` = _EventID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
