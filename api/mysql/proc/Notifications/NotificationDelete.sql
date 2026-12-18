USE `naTerenu`;
DROP PROCEDURE IF EXISTS `NotificationDelete`;
DELIMITER $$
CREATE PROCEDURE `NotificationDelete`(
    IN _NotificationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    UPDATE Notifications
    SET `IsDeleted` = 1
    WHERE `NotificationID` = _NotificationID AND `UserID` = _UserID;

    SELECT mycode AS exit_code;
END
