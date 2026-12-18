USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminActionLog`;
DELIMITER $$
CREATE PROCEDURE `AdminActionLog`(
    IN _ActorUserID INT UNSIGNED,
    IN _Action      VARCHAR(60),
    IN _TargetType  VARCHAR(20),
    IN _TargetID    BIGINT UNSIGNED,
    IN _Summary     VARCHAR(255),
    IN _Details     JSON,
    IN _RequestID   CHAR(36),
    IN _Result      TINYINT UNSIGNED
)
MyProc:BEGIN
    -- One audit row (DB 23, ported from busLine). Written by AdminService.runAudited
    -- only. ActorRole is read here so the row records who the actor was AT THE TIME.
    DECLARE myactorrole TINYINT UNSIGNED DEFAULT 255;
    SELECT `Role` INTO myactorrole FROM `Users` WHERE `UserID` = _ActorUserID LIMIT 1;
    INSERT INTO `AdminActions`
        (`ActorUserID`, `ActorRole`, `Action`, `TargetType`, `TargetID`, `Summary`, `Details`, `RequestID`, `Result`)
    VALUES
        (COALESCE(_ActorUserID, 0), COALESCE(myactorrole, 255), COALESCE(_Action, ''), COALESCE(_TargetType, ''),
         COALESCE(_TargetID, 0), LEFT(COALESCE(_Summary, ''), 255), _Details, LEFT(COALESCE(_RequestID, ''), 36),
         COALESCE(_Result, 1));
    SELECT LAST_INSERT_ID() AS `AdminActionID`;
END $$
DELIMITER ;
