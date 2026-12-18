USE `naTerenu`;
DROP PROCEDURE IF EXISTS `NotificationCreate`;
DELIMITER $$
CREATE PROCEDURE `NotificationCreate`(
    IN _UserID     INT UNSIGNED,
    IN _FromUserID INT UNSIGNED,
    IN _Type       VARCHAR(30),
    IN _RefID      INT UNSIGNED,
    IN _Message    VARCHAR(255)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE mynotification INT UNSIGNED DEFAULT 0;

    -- An alert raised from a request handler. The club and guardian procs INSERT theirs inline,
    -- inside their own transaction; this is for the API.
    --
    -- _Type is VARCHAR here, not the ENUM: MySQL coerces it on insert and rejects an
    -- unknown value, which is the behaviour we want — a typo fails loudly rather
    -- than silently storing ''.
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        VALUES (_UserID, _FromUserID, _Type, _RefID, _Message);
    SET mynotification = LAST_INSERT_ID();

    SELECT mynotification AS `NotificationID`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
