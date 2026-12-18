USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminPushTokenDelete`;
DELIMITER $$
CREATE PROCEDURE `AdminPushTokenDelete`(
    IN _ActorUserID INT UNSIGNED,   -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _TokenID     INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. Removes one registered device token.
    --
    -- A HARD delete, and that is right: the row is a delivery address, not a record
    -- of anything that happened. Nothing references it, nothing reports on it, and a
    -- soft-deleted address would still have to be excluded by every sender -- an
    -- exclusion somebody eventually forgets.
    --
    -- The device simply registers again on its next launch, which is what makes this
    -- safe: the cure for a token that no longer works is to remove it and let the
    -- app replace it. PushService already does exactly this for a non-Expo token it
    -- finds while sending; this is the same cleanup, on purpose rather than as a
    -- side effect.
    --
    -- Returns the row as it was, so the audit line can name the device and the owner
    -- without the caller having to have looked first.
    --
    -- Exit codes: 0 ok | 115203 not an admin | 115208 no such token.

    DECLARE mycode      INT DEFAULT 0;
    DECLARE myactorrole INT DEFAULT NULL;
    DECLARE myuserid    INT UNSIGNED DEFAULT NULL;
    DECLARE myplatform  VARCHAR(10)  DEFAULT NULL;
    DECLARE mydeviceid  VARCHAR(100) DEFAULT NULL;
    DECLARE mymasked    VARCHAR(40)  DEFAULT NULL;

    SELECT `Role` INTO myactorrole
        FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT `UserID`, `Platform`, `DeviceID`,
           CONCAT(LEFT(`PushToken`, 12), '...', RIGHT(`PushToken`, 6))
      INTO myuserid, myplatform, mydeviceid, mymasked
        FROM `UserDeviceTokens` WHERE `UserDeviceTokenID` = _TokenID
        LIMIT 1;

    IF myuserid IS NULL
    THEN
        SET mycode = 115208;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DELETE FROM `UserDeviceTokens` WHERE `UserDeviceTokenID` = _TokenID;

    SELECT
        'result'   AS _set,
        _TokenID   AS UserDeviceTokenID,
        myuserid   AS UserID,
        (SELECT `Email` FROM `Users` WHERE `UserID` = myuserid LIMIT 1) AS Email,
        myplatform AS Platform,
        mydeviceid AS DeviceID,
        mymasked   AS TokenMasked,
        -- What the owner has left. 0 means every OS notification to this person now
        -- goes nowhere until their app registers again.
        (SELECT COUNT(*) FROM `UserDeviceTokens` WHERE `UserID` = myuserid) AS TokensLeft;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
