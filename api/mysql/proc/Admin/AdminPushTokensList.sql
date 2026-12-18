USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminPushTokensList`;
DELIMITER $$
CREATE PROCEDURE `AdminPushTokensList`(
    IN _ActorUserID INT UNSIGNED,   -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _UserID      INT UNSIGNED    -- 0 = every device on the platform
)
MyProc:BEGIN
    -- ADMIN ONLY. Every registered push token, with its owner and its age (busLine's
    -- proc). Empty until an app build registers push tokens (task 05), and the web
    -- app never does -- the screen is ready for when they come.
    --
    -- Worth a screen because of what silence means here: OS notifications need a
    -- registered token, and a platform with none sends pushes that reach nobody,
    -- with no error anywhere. The alert ROWS are still written -- the app shows them
    -- on its next open or poll -- so the failure is invisible from every other
    -- screen.
    --
    -- **The token itself is never returned in full.** An Expo push token is a
    -- capability: anyone holding it can send that device a notification through
    -- Expo's public API, with no credential of ours involved. An admin screen needs
    -- to identify a device, not to be able to message it out of band -- so the value
    -- is masked here, in the database, rather than trusted to be masked by every
    -- consumer.
    --
    -- `Expo` is also reported: PushService drops (and deletes) anything that is not
    -- an ExponentPushToken when it tries to send, so a row failing this test is one
    -- that will vanish on the next send attempt rather than deliver anything.
    --
    -- Exit codes: 0 ok | 115203 not an admin.

    DECLARE mycode      INT DEFAULT 0;
    DECLARE myactorrole INT DEFAULT NULL;

    SELECT `Role` INTO myactorrole
        FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT
        t.`UserDeviceTokenID`,
        t.`UserID`,
        u.`Email`,
        u.`Activity`        AS UserActivity,
        t.`Platform`,
        t.`DeviceID`,
        t.`AppVersion`,
        -- First 12 and last 6 characters. Enough to match a row against a device or
        -- a log line, useless for sending anything.
        CONCAT(LEFT(t.`PushToken`, 12), '...', RIGHT(t.`PushToken`, 6)) AS TokenMasked,
        LENGTH(t.`PushToken`)                                           AS TokenLength,
        IF(t.`PushToken` LIKE 'ExponentPushToken[%', 1, 0)              AS Expo,
        t.`LastSeenLC`,
        t.`DateLC`,
        TIMESTAMPDIFF(DAY, t.`LastSeenLC`, NOW())                       AS StaleDays
    FROM `UserDeviceTokens` t
    LEFT JOIN `Users` u ON u.`UserID` = t.`UserID`
    WHERE IFNULL(_UserID, 0) = 0 OR t.`UserID` = _UserID
    ORDER BY t.`LastSeenLC` DESC, t.`UserDeviceTokenID` DESC;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
