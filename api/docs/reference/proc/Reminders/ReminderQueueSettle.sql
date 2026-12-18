USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueSettle`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueSettle`(
    IN _QueueID INT UNSIGNED,
    IN _Ok      TINYINT UNSIGNED,
    IN _Error   VARCHAR(255)
)
MyProc:BEGIN
    -- Close a claimed row: sent, or failed and released for one more go.
    --
    -- A failure goes back to Status 0 rather than to 3, so the next claim picks it
    -- up -- but Attempts was already incremented at claim time, so it can only
    -- come back twice before the `Attempts < 3` filter leaves it alone for good.
    -- That is deliberate: a reminder is worth two retries and no more. A push that
    -- finally arrives three days late is not a reminder, it is a puzzle.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myattempts INT DEFAULT 0;

    SELECT `Attempts` INTO myattempts
        FROM `ReminderQueue` WHERE `QueueID` = _QueueID LIMIT 1;

    IF IFNULL(_Ok, 0) = 1 THEN
        UPDATE `ReminderQueue`
            SET `Status` = 2, `SentAt` = NOW(), `ClaimToken` = NULL, `LastError` = ''
            WHERE `QueueID` = _QueueID;
    ELSE
        UPDATE `ReminderQueue`
            SET `Status`     = IF(myattempts >= 3, 3, 0),
                `ClaimToken` = NULL,
                `LastError`  = IFNULL(_Error, '')
            WHERE `QueueID` = _QueueID;
    END IF;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
