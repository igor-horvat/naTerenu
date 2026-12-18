USE `naTerenu`;
DROP PROCEDURE IF EXISTS `NotificationMarkAllRead`;
DELIMITER $$
CREATE PROCEDURE `NotificationMarkAllRead`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    UPDATE Notifications SET `IsRead` = 1 WHERE `UserID` = _UserID AND `IsRead` = 0 AND `IsDeleted` = 0;

    SELECT mycode AS exit_code;
END
