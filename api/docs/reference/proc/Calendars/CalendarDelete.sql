USE `weAndMe`;
DROP PROCEDURE IF EXISTS `CalendarDelete`;
DELIMITER $$
CREATE PROCEDURE `CalendarDelete`(
    IN _CalendarID INT UNSIGNED,
    IN _UserID     INT UNSIGNED
)
MyProc:BEGIN
    -- Soft delete. Never gated on the module: removing things must always work.
    --
    -- WHAT HAPPENS TO ITS EVENTS depends on who could see them:
    --   * a household calendar's events MOVE to the Family calendar -- nothing the
    --     family wrote down is lost because somebody tidied the calendar list;
    --   * a private calendar's events are DELETED with it. Moving them into Family
    --     would show the whole household what was private a moment ago.
    -- Either way their EventIDs survive, so attendees and reminder settings stay.
    --
    -- The default calendar cannot be deleted (103908): it is where the events of
    -- every other deleted calendar go. Adults only (103907).
    DECLARE mycode        INT DEFAULT 0;
    DECLARE myrole        INT DEFAULT -1;
    DECLARE myhouseid     INT UNSIGNED DEFAULT 0;
    DECLARE myvis         VARCHAR(10) DEFAULT 'household';
    DECLARE myowner       INT UNSIGNED DEFAULT 0;
    DECLARE mydefaultflag TINYINT DEFAULT 0;
    DECLARE myrollback    INT DEFAULT 0;
    DECLARE myfamily      INT UNSIGNED DEFAULT NULL;
    DECLARE mymoved       INT DEFAULT 0;
    DECLARE mydeleted     INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    SELECT c.`HouseholdID`, c.`Visibility`, IFNULL(c.`OwnerUserID`, 0), c.`IsDefault`
        INTO myhouseid, myvis, myowner, mydefaultflag
        FROM `Calendars` c
        WHERE c.`CalendarID` = _CalendarID AND c.`IsDeleted` = 0
        LIMIT 1;
    IF myhouseid = 0 THEN
        SET mycode = 103906;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        WHERE hm.`HouseholdID` = myhouseid AND hm.`UserID` = _UserID
        LIMIT 1;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Somebody else's private calendar does not exist, as far as the caller can tell:
    -- "not found", never "not yours", which would confirm that it is there.
    IF myvis = 'private' AND myowner <> _UserID THEN
        SET mycode = 103906;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole = 2 THEN
        SET mycode = 103907;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mydefaultflag = 1 THEN
        SET mycode = 103908;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `CalendarDefaultEnsure`(myhouseid, myfamily);

    START TRANSACTION;

    IF myvis = 'private' THEN
        -- Pending reminders about them, withdrawn. ReminderQueueCancel works on one
        -- RefID at a time; this is the same update for the whole calendar.
        UPDATE `ReminderQueue`
            SET `Status` = 4, `ClaimToken` = NULL
            WHERE `Kind` = 'event' AND `Status` IN (0, 1)
              AND `RefID` IN (SELECT `EventID` FROM `Events` WHERE `CalendarID` = _CalendarID);
        UPDATE `Events` SET `IsDeleted` = 1
            WHERE `CalendarID` = _CalendarID AND `IsDeleted` = 0;
        SET mydeleted = ROW_COUNT();
    ELSE
        -- Counted first, live events only: that is the number the screen reports.
        SELECT COUNT(*) INTO mymoved FROM `Events`
            WHERE `CalendarID` = _CalendarID AND `IsDeleted` = 0;
        -- Deleted events move too, so nothing points at a dead calendar.
        UPDATE `Events` SET `CalendarID` = myfamily WHERE `CalendarID` = _CalendarID;
    END IF;

    UPDATE `Calendars` SET `IsDeleted` = 1 WHERE `CalendarID` = _CalendarID;
    DELETE FROM `UserCalendarPrefs` WHERE `CalendarID` = _CalendarID;

    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 103910;
    ELSE
        COMMIT;
    END IF;

    SELECT _CalendarID AS `CalendarID`, myfamily AS `MovedToCalendarID`,
           mymoved AS `EventsMoved`, mydeleted AS `EventsDeleted`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
