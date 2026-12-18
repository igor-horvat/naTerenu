USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ReminderQueueAdd`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueAdd`(
    IN _Kind    VARCHAR(20),
    IN _RefID   INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,       -- 0 = a personal reminder
    IN _UserID  INT UNSIGNED,
    -- UTC. The caller computes it from the local wish plus the time zone (Europe/Zagreb for a
    -- club's dates; Users.Timezone for a personal one); this proc never converts anything,
    -- because a conversion that happens in two places happens two ways.
    IN _FireAt  DATETIME,
    IN _Channel VARCHAR(10),        -- push | email
    IN _Message VARCHAR(255)
)
MyProc:BEGIN
    -- Owe somebody a reminder (ported from weAndMe). Safe to call repeatedly: INSERT IGNORE
    -- against UK_ReminderQueue_Once, so a feeder that runs twice queues one reminder and not two.
    --
    -- A row already sent (Status 2) also holds that unique key, which is exactly what stops a
    -- re-run re-sending it. Rescheduling is therefore a CANCEL of the old FireAt followed by
    -- an add of the new one, never an UPDATE in place -- see ReminderQueueCancel.
    --
    -- A CLUB'S reminder to a parent must pass ClubSendCheck('parents') in the FEEDER before it
    -- calls this (a club in setup sends nothing), and ReminderQueueClaim checks the club again
    -- at fire time.
    -- Codes: 103601 no time or no recipient.
    DECLARE mycode INT DEFAULT 0;
    IF _FireAt IS NULL OR _UserID IS NULL OR _UserID = 0 THEN
        SET mycode = 103601;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    -- Nothing is queued for a past time. A feeder catching up after an outage would otherwise
    -- deliver a week of reminders in one burst, which is worse than having missed them.
    -- UTC_TIMESTAMP, not NOW(): FireAt is UTC, NOW() is the server's local time.
    IF _FireAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR) THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `ReminderQueue` (`Kind`, `RefID`, `ClubID`, `UserID`, `FireAt`, `Channel`, `Message`)
        VALUES (_Kind, IFNULL(_RefID, 0), IFNULL(_ClubID, 0), _UserID, _FireAt,
                IF(IFNULL(_Channel, '') = 'email', 'email', 'push'), LEFT(IFNULL(_Message, ''), 255));
    SELECT mycode AS exit_code;
END $$

DELIMITER ;
