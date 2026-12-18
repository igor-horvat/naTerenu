USE `naTerenu`;
DROP PROCEDURE IF EXISTS `NotificationMarkRead`;
DELIMITER $$
CREATE PROCEDURE `NotificationMarkRead`(
    IN _NotificationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    UPDATE Notifications
    SET `IsRead` = 1
    WHERE `NotificationID` = _NotificationID AND `UserID` = _UserID;

    SELECT mycode AS exit_code;
END
