USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventSetCalendar`;
DELIMITER $$
CREATE PROCEDURE `EventSetCalendar`(
    IN _EventID    INT UNSIGNED,
    IN _UserID     INT UNSIGNED,
    IN _CalendarID INT UNSIGNED
)
MyProc:BEGIN
    -- Move an event to another of the household's calendars, keeping the event.
    --
    -- Its own proc rather than an EventUpdate with one field set: EventUpdate takes
    -- the WHOLE event (attendees are replaced; a NULL RecurrenceUntil means "repeat
    -- for ever"), so a partial call would wipe them. And a delete-and-recreate would
    -- lose the attendees and the reminder settings (devel-PLAN 9A.1, decision 3).
    --
    -- Both ends are checked against the caller: an event in somebody else's private
    -- calendar is "not found" (103904), and so is a target calendar they cannot see
    -- (103906). Moving into one's own private calendar hides the event from the rest
    -- of the family; moving out of it shows it. Both are the owner's choice.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mytarget  INT UNSIGNED DEFAULT 0;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;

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

    SELECT c.`CalendarID` INTO mytarget
        FROM `Calendars` c
        WHERE c.`CalendarID` = _CalendarID AND c.`HouseholdID` = myhouseid AND c.`IsDeleted` = 0
          AND (c.`Visibility` = 'household' OR c.`OwnerUserID` = _UserID)
        LIMIT 1;
    IF mytarget = 0 THEN
        SET mycode = 103906;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'calendar', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        SET mycode = 103301;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `Events` SET `CalendarID` = mytarget WHERE `EventID` = _EventID;

    -- Who may be reminded can change with the calendar (into a private one: only its
    -- owner), so what was queued is withdrawn and fed again for the new audience.
    CALL `ReminderQueueCancel`('event', _EventID);
    CALL `ReminderQueueFeedEvents`(_EventID);

    SELECT e.* FROM `Events` e WHERE e.`EventID` = _EventID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
