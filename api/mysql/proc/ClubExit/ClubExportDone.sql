USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportDone`;
DELIMITER $$
CREATE PROCEDURE `ClubExportDone`(
    IN _ExportID INT UNSIGNED,
    IN _S3Key    VARCHAR(255),
    IN _FileName VARCHAR(160),
    IN _Size     BIGINT UNSIGNED,
    IN _Contents JSON,
    IN _KeepDays SMALLINT UNSIGNED   -- how long the ZIP is kept (clubExportRules.EXPORT_KEEP_DAYS)
)
MyProc:BEGIN
    -- THE JOBS WORKER stored a club's ZIP (task 26): the export is READY until ExpiresAt, and the requester gets the alert
    -- `club_export_ready` (the message: the club's short name; RefID = the export) -- "a download link sent as an alert": the
    -- console's Postavke kluba > Izvoz downloads it. A requester who is gone (erased) gets nothing; the club's presidents see it there.
    -- Only a RUNNING export is finished (a stale claim that was taken again is not): 118003 otherwise, and the worker deletes the file.
    -- Sets: export { ExportID, ClubID, Status }, alerts (the new alert rows).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myby INT UNSIGNED DEFAULT NULL;
    DECLARE mylast INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubExportDone: ', IFNULL(@myerr, '')), 100));
        SELECT 118007 AS exit_code;
    END;
    SELECT x.`ClubID`, x.`RequestedByUserID` INTO myclub, myby FROM `ClubExports` x
        WHERE x.`ExportID` = _ExportID AND x.`Status` = 'running' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118003 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylast = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    UPDATE `ClubExports` SET `Status` = 'ready', `ReadyAt` = NOW(), `ExpiresAt` = NOW() + INTERVAL GREATEST(1, IFNULL(_KeepDays, 7)) DAY,
           `FileS3Key` = _S3Key, `FileName` = LEFT(_FileName, 160), `SizeBytes` = IFNULL(_Size, 0), `Contents` = _Contents, `ErrorCode` = NULL
        WHERE `ExportID` = _ExportID;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT u.`UserID`, NULL, 'club_export_ready', _ExportID, LEFT(c.`ShortName`, 255)
        FROM `Users` u INNER JOIN `Clubs` c ON c.`ClubID` = myclub
        WHERE u.`UserID` = myby AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    COMMIT;
    SELECT 'export' AS _set, _ExportID AS `ExportID`, myclub AS `ClubID`, 'ready' AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'club_export_ready' AND n.`RefID` = _ExportID;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
