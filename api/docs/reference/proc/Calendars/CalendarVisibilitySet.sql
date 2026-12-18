USE `weAndMe`;
DROP PROCEDURE IF EXISTS `CalendarVisibilitySet`;
DELIMITER $$
CREATE PROCEDURE `CalendarVisibilitySet`(
    IN _CalendarID INT UNSIGNED,
    IN _UserID     INT UNSIGNED,
    IN _IsVisible  TINYINT UNSIGNED
)
MyProc:BEGIN
    -- The caller's own on/off switch for one calendar in the combined view. A
    -- preference, not a permission, so any role and never gated on the module.
    --
    -- Switching back ON deletes the row rather than writing IsVisible = 1: no row
    -- already means visible, and the table then only holds what somebody turned off.
    DECLARE mycode        INT DEFAULT 0;
    DECLARE myrole        INT DEFAULT -1;
    DECLARE myhouseid     INT UNSIGNED DEFAULT 0;
    DECLARE myvis         VARCHAR(10) DEFAULT 'household';
    DECLARE myowner       INT UNSIGNED DEFAULT 0;
    DECLARE mydefaultflag TINYINT DEFAULT 0;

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

    IF IFNULL(_IsVisible, 1) = 1 THEN
        DELETE FROM `UserCalendarPrefs` WHERE `UserID` = _UserID AND `CalendarID` = _CalendarID;
    ELSE
        INSERT INTO `UserCalendarPrefs` (`UserID`, `CalendarID`, `IsVisible`)
            VALUES (_UserID, _CalendarID, 0)
            ON DUPLICATE KEY UPDATE `IsVisible` = 0;
    END IF;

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
