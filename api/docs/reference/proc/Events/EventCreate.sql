USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventCreate`;
DELIMITER $$
CREATE PROCEDURE `EventCreate`(
    IN _HouseholdID     INT UNSIGNED,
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
    -- Comma-separated member UserIDs. Empty means the whole household.
    IN _AttendeeIDs     VARCHAR(255),
    -- Since E2. NULL = the household's default "Family" calendar.
    IN _CalendarID      INT UNSIGNED,
    -- DB 45. Comma-separated PersonIDs of People without an account (a child with
    -- no phone). Empty = nobody of that kind.
    IN _AttendeePersonIDs VARCHAR(255)
)
MyProc:BEGIN
    -- THE QUOTA IS EVENTS PER MONTH, not events ever. A calendar whose free tier
    -- fills up permanently after ten entries is a calendar people abandon in
    -- month two; ten a month is a real if modest calendar. The counting lives in
    -- ModuleQuotaCheck, which is why that branch reads the current month rather
    -- than the whole table.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myrole     INT DEFAULT -1;
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mynewid    INT UNSIGNED DEFAULT 0;
    DECLARE mycalendar INT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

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

    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'calendar', myenabled, myallowed);
    IF myallowed = 0 THEN
        SET mycode = 103302;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _StartsAt IS NULL OR _EndsAt IS NULL OR _EndsAt < _StartsAt THEN
        SET mycode = 103902;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- A recurrence that ends before it starts produces nothing at all, silently,
    -- and the user is left looking at an empty calendar wondering what they did.
    IF _Recurrence IS NOT NULL AND _Recurrence <> 'none'
       AND _RecurrenceUntil IS NOT NULL AND _RecurrenceUntil < DATE(_StartsAt) THEN
        SET mycode = 103903;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The calendar: the household's default when none is named, otherwise one of
    -- THIS household's calendars that the caller can see. A private calendar of
    -- somebody else is "not found" (103906), never "not yours".
    IF _CalendarID IS NULL THEN
        CALL `CalendarDefaultEnsure`(_HouseholdID, mycalendar);
    ELSE
        SELECT c.`CalendarID` INTO mycalendar
            FROM `Calendars` c
            WHERE c.`CalendarID` = _CalendarID AND c.`HouseholdID` = _HouseholdID AND c.`IsDeleted` = 0
              AND (c.`Visibility` = 'household' OR c.`OwnerUserID` = _UserID)
            LIMIT 1;
        IF mycalendar IS NULL THEN
            SET mycode = 103906;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;

    START TRANSACTION;

    INSERT INTO `Events`
        (`HouseholdID`, `CalendarID`, `Title`, `StartsAt`, `EndsAt`, `IsAllDay`, `Location`,
         `Notes`, `Recurrence`, `RecurrenceUntil`, `Colour`, `CreatedByUserID`)
    VALUES
        (_HouseholdID, mycalendar, _Title, _StartsAt, _EndsAt, IFNULL(_IsAllDay, 0),
         IFNULL(_Location, ''), IFNULL(_Notes, ''), IFNULL(_Recurrence, 'none'),
         _RecurrenceUntil, IFNULL(_Colour, ''), _UserID);
    SET mynewid = LAST_INSERT_ID();

    -- Only real members become attendees. FIND_IN_SET against the membership means
    -- a stranger's id in the list is dropped rather than refused: the event is
    -- still what the user meant, and refusing the whole save over one stale id
    -- from a cached member list helps nobody.
    IF _AttendeeIDs IS NOT NULL AND _AttendeeIDs <> '' THEN
        INSERT IGNORE INTO `EventAttendees` (`EventID`, `UserID`)
            SELECT mynewid, hm.`UserID`
            FROM `HouseholdMembers` hm
            WHERE hm.`HouseholdID` = _HouseholdID
              AND FIND_IN_SET(hm.`UserID`, _AttendeeIDs) > 0;
    END IF;

    -- DB 45: People of THIS household, dropped rather than refused like members.
    IF _AttendeePersonIDs IS NOT NULL AND _AttendeePersonIDs <> '' THEN
        INSERT IGNORE INTO `EventPersonAttendees` (`EventID`, `PersonID`)
            SELECT mynewid, p.`PersonID`
            FROM `People` p
            WHERE p.`HouseholdID` = _HouseholdID AND p.`IsDeleted` = 0
              AND FIND_IN_SET(p.`PersonID`, _AttendeePersonIDs) > 0;
    END IF;

    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 103910;
    ELSE
        COMMIT;
    END IF;

    SELECT e.* FROM `Events` e WHERE e.`EventID` = mynewid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
