USE `naTerenu`;
DROP procedure IF EXISTS `UserDeviceSave`;
DELIMITER $$
CREATE PROCEDURE `UserDeviceSave`(
	IN _UserID INT UNSIGNED, IN _DeviceID VARCHAR(36), IN _DeviceInfo TEXT,
	-- DB 23 (BUILD-STEPS 13.8, ported from busLine): what the client said it is. Clients
	-- always sent these; the old 3-parameter proc threw them away.
	IN _AppVersion VARCHAR(50), IN _AppName VARCHAR(50)
)
MyProc:BEGIN
    -- One sign-in: the device row (counted, with the version that signed in LAST -- a
    -- NULL never overwrites a known value) and a login row with the version of THIS one.
    -- EXIT handler: atomic under a deadlock.
    DECLARE mydeviceid INT UNSIGNED DEFAULT 0;
    DECLARE myversion VARCHAR(20) DEFAULT NULL;
    DECLARE myappname VARCHAR(10) DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SELECT 10 AS exit_code;
    END;

    SET myversion = LEFT(NULLIF(TRIM(COALESCE(_AppVersion, '')), ''), 20);
    SET myappname = LEFT(LOWER(NULLIF(TRIM(COALESCE(_AppName, '')), '')), 10);

	START TRANSACTION;
    INSERT INTO UserDevices (`UserID`, `DeviceID`, `Logins`, `DeviceInfo`, `AppVersion`, `AppName`)
        VALUES ( _UserID, _DeviceID, 1, _DeviceInfo, myversion, myappname )
        ON DUPLICATE KEY UPDATE
            `Logins`     = `Logins` + 1,
            `AppVersion` = COALESCE(myversion, `AppVersion`),
            `AppName`    = COALESCE(myappname, `AppName`);
    SELECT `UserDeviceID` INTO mydeviceid
        FROM UserDevices WHERE `UserID` = _UserID AND `DeviceID` = _DeviceID;
    INSERT INTO UserLogins (`UserDeviceID`, `AppVersion`, `AppName`) VALUES ( mydeviceid, myversion, myappname );
    COMMIT;
	SELECT 0 AS exit_code;
END $$
DELIMITER ;
