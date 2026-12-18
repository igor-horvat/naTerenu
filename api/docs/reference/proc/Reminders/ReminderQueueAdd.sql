USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueAdd`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueAdd`(
    IN _Kind        VARCHAR(10),
    IN _RefID       INT UNSIGNED,
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    -- UTC. The caller computes it from the user's local wish plus Users.Timezone;
    -- this proc never converts anything, because a conversion that happens in two
    -- places happens two ways.
    IN _FireAt      DATETIME,
    IN _Channel     VARCHAR(10)
)
MyProc:BEGIN
    -- Owe somebody a reminder. Safe to call repeatedly: INSERT IGNORE against
    -- UK_ReminderQueue_Once, so a feeder that runs twice, or a bill saved twice in
    -- a second, queues one reminder and not two.
    --
    -- A row already sent (Status 2) also holds that unique key, which is exactly
    -- what stops a re-run re-sending it. Rescheduling is therefore a CANCEL of the
    -- old FireAt followed by an add of the new one, never an UPDATE in place --
    -- see ReminderQueueCancel.
    DECLARE mycode INT DEFAULT 0;

    IF _FireAt IS NULL OR _UserID IS NULL OR _UserID = 0 THEN
        SET mycode = 103601;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Nothing is queued for a past time. A feeder catching up after an outage would
    -- otherwise deliver a week of birthday reminders in one burst, which is worse
    -- than having missed them.
    -- UTC_TIMESTAMP, not NOW(): FireAt is UTC, NOW() is the server's local time.
    IF _FireAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR) THEN
        SET mycode = 0;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    INSERT IGNORE INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    VALUES
        (_Kind, IFNULL(_RefID, 0), IFNULL(_HouseholdID, 0), _UserID, _FireAt,
         IFNULL(_Channel, 'push'));

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
