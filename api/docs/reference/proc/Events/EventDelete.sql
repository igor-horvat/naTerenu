USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventDelete`;
DELIMITER $$
CREATE PROCEDURE `EventDelete`(
    IN _EventID INT UNSIGNED,
    IN _UserID  INT UNSIGNED
)
MyProc:BEGIN
    -- Soft delete, and never gated on the module: removing things must always
    -- work. Cancels whatever the queue still owes about it, because nothing else
    -- will -- ReminderQueue.RefID is not a foreign key and cascades from nothing.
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

    UPDATE `Events` SET `IsDeleted` = 1 WHERE `EventID` = _EventID;

    CALL `ReminderQueueCancel`('event', _EventID);

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
