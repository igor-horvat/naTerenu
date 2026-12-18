USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ReminderQueueCancel`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueCancel`(
    IN _Kind  VARCHAR(20),
    IN _RefID INT UNSIGNED
)
MyProc:BEGIN
    -- Everything still owed about one row, withdrawn (ported from weAndMe).
    --
    -- CALLED BY EVERY DELETE AND EVERY RESCHEDULE of a row reminders are about. RefID is not a
    -- foreign key -- it points at a different table depending on Kind -- so nothing cascades
    -- and this proc is the only thing standing between a cancelled training and a push about
    -- it the next morning.
    --
    -- Only pending rows. A reminder already sent is history and stays; cancelling it would
    -- also free its unique key and let the feeder send it again.
    DECLARE mycode INT DEFAULT 0;
    UPDATE `ReminderQueue`
        SET `Status` = 4, `ClaimToken` = NULL
        WHERE `Kind` = _Kind AND `RefID` = _RefID AND `Status` IN (0, 1);
    SELECT mycode AS exit_code;
END $$

DELIMITER ;
