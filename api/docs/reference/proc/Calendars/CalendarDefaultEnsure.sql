USE `weAndMe`;
DROP PROCEDURE IF EXISTS `CalendarDefaultEnsure`;
DELIMITER $$
CREATE PROCEDURE `CalendarDefaultEnsure`(
    IN  _HouseholdID INT UNSIGNED,
    OUT _CalendarID  INT UNSIGNED
)
MyProc:BEGIN
    -- The household's default "Family" calendar, created if it is somehow missing.
    --
    -- HouseholdCreate seeds it and ver16_to_ver17 backfilled it, so the create branch
    -- should never run -- it is here so that an event can never be refused for want
    -- of a calendar. INSERT IGNORE against UK_Calendars_Default: two callers racing
    -- here make one row, not two.
    --
    -- NO RESULT SETS: called from inside other procs, whose callers read result
    -- sets positionally. Like ModuleQuotaCheck, it answers through OUT only.
    SET _CalendarID = NULL;

    SELECT c.`CalendarID` INTO _CalendarID
        FROM `Calendars` c
        WHERE c.`HouseholdID` = _HouseholdID AND c.`IsDefault` = 1 AND c.`IsDeleted` = 0
        LIMIT 1;

    IF _CalendarID IS NULL THEN
        INSERT IGNORE INTO `Calendars`
            (`HouseholdID`, `OwnerUserID`, `Name`, `Colour`, `Visibility`, `IsDefault`, `SortOrder`)
        VALUES (_HouseholdID, NULL, 'Family', '#4F86F7', 'household', 1, 0);

        SELECT c.`CalendarID` INTO _CalendarID
            FROM `Calendars` c
            WHERE c.`HouseholdID` = _HouseholdID AND c.`IsDefault` = 1 AND c.`IsDeleted` = 0
            LIMIT 1;
    END IF;
END $$
DELIMITER ;
