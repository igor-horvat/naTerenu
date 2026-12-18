USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSessionsGet`;
DELIMITER $$
CREATE PROCEDURE `UserSessionsGet`(
    IN _UserID     INT UNSIGNED,
    -- The calling token's jti, so the list can say "this device".
    IN _CurrentJti VARCHAR(36)
)
MyProc:BEGIN
    -- "Where am I signed in" (this platform's own; busLine has only the staff view): the
    -- caller's live sessions, newest first, with the device the app described at
    -- sign-in. Only the caller's own -- there is no way to name anybody else's.
    SELECT s.`SessionID`, s.`IssuedAt`, s.`ExpiresAt`, s.`AppName`, s.`AppVersion`,
           IFNULL(dv.`DeviceInfo`, '') AS `DeviceInfo`,
           IF(s.`Jti` = IFNULL(_CurrentJti, ''), 1, 0) AS `IsCurrent`
        FROM `UserSessions` s
        LEFT JOIN `UserDevices` dv ON dv.`UserID` = s.`UserID` AND dv.`DeviceID` = s.`DeviceID`
        WHERE s.`UserID` = _UserID
          AND s.`RevokedAt` IS NULL
          AND s.`ExpiresAt` > NOW()
        ORDER BY IsCurrent DESC, s.`IssuedAt` DESC
        LIMIT 50;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
