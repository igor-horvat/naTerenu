USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminActionsList`;
DELIMITER $$
CREATE PROCEDURE `AdminActionsList`(
    IN _ActorUserID INT UNSIGNED,
    -- '' = every target; otherwise only this TargetType (and TargetID when > 0).
    IN _TargetType  VARCHAR(20),
    IN _TargetID    BIGINT UNSIGNED,
    IN _Limit       INT UNSIGNED,
    IN _Offset      INT UNSIGNED
)
MyProc:BEGIN
    -- The console's audit log, newest first, with the actor's name. Staff only (115202).
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT 'rows' AS _set, a.`AdminActionID`, a.`ActorUserID`, a.`ActorRole`,
           TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, ''))) AS `ActorName`,
           a.`Action`, a.`TargetType`, a.`TargetID`, a.`Summary`, a.`Details`, a.`RequestID`, a.`Result`, a.`DateLC`
        FROM `AdminActions` a
        LEFT JOIN `Users` u ON u.`UserID` = a.`ActorUserID`
        WHERE (IFNULL(_TargetType, '') = '' OR a.`TargetType` = _TargetType)
          AND (IFNULL(_TargetID, 0) = 0 OR a.`TargetID` = _TargetID)
        ORDER BY a.`AdminActionID` DESC
        LIMIT _Limit OFFSET _Offset;
    SELECT 'total' AS _set, COUNT(*) AS `TotalCount`
        FROM `AdminActions` a
        WHERE (IFNULL(_TargetType, '') = '' OR a.`TargetType` = _TargetType)
          AND (IFNULL(_TargetID, 0) = 0 OR a.`TargetID` = _TargetID);
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
