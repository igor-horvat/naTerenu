USE `weAndMe`;
DROP PROCEDURE IF EXISTS `CalendarsGet`;
DELIMITER $$
CREATE PROCEDURE `CalendarsGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- The household's calendars AS THIS USER SEES THEM: every household calendar,
    -- plus their own private ones, never anybody else's. IsVisible is their own
    -- switch in the combined view (no UserCalendarPrefs row = on).
    --
    -- A read, so not gated on the module. Any role, children included: a child sees
    -- the family's calendars and may switch them on and off.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE mydefault INT UNSIGNED DEFAULT NULL;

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

    CALL `CalendarDefaultEnsure`(_HouseholdID, mydefault);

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
    WHERE c.`HouseholdID` = _HouseholdID
      AND c.`IsDeleted` = 0
      AND (c.`Visibility` = 'household' OR c.`OwnerUserID` = _UserID)
    ORDER BY c.`IsDefault` DESC, c.`SortOrder`, c.`Name`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
