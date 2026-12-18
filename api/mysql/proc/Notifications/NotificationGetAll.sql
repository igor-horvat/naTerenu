USE `naTerenu`;
DROP PROCEDURE IF EXISTS `NotificationGetAll`;
DELIMITER $$
CREATE PROCEDURE `NotificationGetAll`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    SELECT
        n.`NotificationID`,
        n.`FromUserID`,
        u.`Name`    AS FromName,
        u.`Surname` AS FromSurname,
        n.`Type`,
        n.`RefID`,
        n.`Message`,
        n.`IsRead`,
        n.`DateLC`
    FROM Notifications n
    LEFT JOIN Users u ON u.`UserID` = n.`FromUserID`
    WHERE n.`UserID` = _UserID AND n.`IsDeleted` = 0
    ORDER BY n.`DateLC` DESC
    LIMIT 100;

    SELECT mycode AS exit_code;
END
