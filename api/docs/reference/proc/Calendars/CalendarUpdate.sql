USE `weAndMe`;
DROP PROCEDURE IF EXISTS `CalendarUpdate`;
DELIMITER $$
CREATE PROCEDURE `CalendarUpdate`(
    IN _CalendarID INT UNSIGNED,
    IN _UserID     INT UNSIGNED,
    IN _Name       VARCHAR(60),
    IN _Colour     CHAR(7),
    IN _SortOrder  TINYINT UNSIGNED
)
MyProc:BEGIN
    -- Rename, recolour, reorder. NULL keeps a field. Visibility is NOT editable, by
    -- decision: private -> household would expose every event in it at once, and
    -- household -> private would hide the family's events from the family.
    --
    -- Adults only (103907), like creating one; anybody else's private calendar is
    -- "not found" (103906).
    DECLARE mycode        INT DEFAULT 0;
    DECLARE myrole        INT DEFAULT -1;
    DECLARE myhouseid     INT UNSIGNED DEFAULT 0;
    DECLARE myvis         VARCHAR(10) DEFAULT 'household';
    DECLARE myowner       INT UNSIGNED DEFAULT 0;
    DECLARE mydefaultflag TINYINT DEFAULT 0;
    DECLARE myenabled     TINYINT DEFAULT 0;
    DECLARE myallowed     TINYINT DEFAULT 0;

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

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'calendar', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        SET mycode = 103301;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `Calendars`
        SET `Name`      = IFNULL(NULLIF(_Name, ''), `Name`),
            `Colour`    = IFNULL(NULLIF(_Colour, ''), `Colour`),
            `SortOrder` = IFNULL(_SortOrder, `SortOrder`)
        WHERE `CalendarID` = _CalendarID;

    SELECT
        c.`CalendarID`, c.`HouseholdID`, c.`Name`, c.`Colour`, c.`Visibility`,
        c.`IsDefault`, c.`Source`, c.`SortOrder`,
        IF(c.`OwnerUserID` = _UserID, 1, 0) AS `IsMine`,
        IFNULL(p.`IsVisible`, 1) AS `IsVisible`,
        (SELECT COUNT(*) FROM `Events` e
          WHERE e.`CalendarID` = c.`CalendarID` AND e.`IsDeleted` = 0) AS `EventCount`
    FROM `Calendars` c
    LEFT JOIN `UserCalendarPrefs` p
        ON p.`CalendarID` = c.`CalendarID` AND p.`UserID` = _UserID
    WHERE c.`CalendarID` = _CalendarID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
