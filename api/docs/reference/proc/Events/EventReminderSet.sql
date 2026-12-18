USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventReminderSet`;
DELIMITER $$
CREATE PROCEDURE `EventReminderSet`(
    IN _EventID       INT UNSIGNED,
    IN _UserID        INT UNSIGNED,
    -- Comma-separated lead times in minutes: '10,1440'. Empty removes them all.
    IN _MinutesBefore VARCHAR(100)
)
MyProc:BEGIN
    -- Replaces an event's reminder intentions wholesale. What is actually owed is
    -- a ReminderQueue row written later by the feeder; nothing here sends anything.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;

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

    DELETE FROM `EventReminders` WHERE `EventID` = _EventID;

    -- Numbers only, and capped at four weeks. A lead time parsed out of arbitrary
    -- text would otherwise become 0 and fire at the moment the event starts.
    IF _MinutesBefore IS NOT NULL AND _MinutesBefore <> '' THEN
        INSERT IGNORE INTO `EventReminders` (`EventID`, `MinutesBefore`, `Channel`)
        WITH RECURSIVE seq (n) AS (
            SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 10
        )
        SELECT _EventID,
               CAST(TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(_MinutesBefore, ',', seq.n), ',', -1)) AS UNSIGNED),
               'push'
        FROM seq
        WHERE seq.n <= (LENGTH(_MinutesBefore) - LENGTH(REPLACE(_MinutesBefore, ',', '')) + 1)
          AND CAST(TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(_MinutesBefore, ',', seq.n), ',', -1)) AS UNSIGNED)
              BETWEEN 0 AND 40320;
    END IF;

    CALL `ReminderQueueCancel`('event', _EventID);
    -- And queue what is owed in the next 48 hours now, not at tonight's feed: a
    -- reminder set at 10:00 for an 11:00 event would otherwise never go out.
    CALL `ReminderQueueFeedEvents`(_EventID);

    SELECT r.`ReminderID`, r.`EventID`, r.`MinutesBefore`, r.`Channel`
        FROM `EventReminders` r WHERE r.`EventID` = _EventID
        ORDER BY r.`MinutesBefore`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
