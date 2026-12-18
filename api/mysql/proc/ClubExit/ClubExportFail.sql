USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportFail`;
DELIMITER $$
CREATE PROCEDURE `ClubExportFail`(
    IN _ExportID INT UNSIGNED,
    IN _Code     INT UNSIGNED
)
MyProc:BEGIN
    -- THE JOBS WORKER could not build a club's export (task 26). A refusal that will not change by trying again (118008: the
    -- requester is no longer the club's president; 118006: no storage) and the third try mark it FAILED and tell the requester
    -- (`club_export_failed`); anything else goes back to the queue for the next minute.
    -- Sets: export { ExportID, Status }, alerts.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myby INT UNSIGNED DEFAULT NULL;
    DECLARE mytries TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfinal TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylast INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubExportFail: ', IFNULL(@myerr, '')), 100));
        SELECT 118007 AS exit_code;
    END;
    SELECT x.`ClubID`, x.`RequestedByUserID`, x.`Tries` INTO myclub, myby, mytries FROM `ClubExports` x
        WHERE x.`ExportID` = _ExportID AND x.`Status` = 'running' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118003 AS exit_code; LEAVE MyProc;
    END IF;
    SET myfinal = IF(mytries >= 3 OR _Code IN (118008, 118006, 117001, 118001), 1, 0);
    SET mylast = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    UPDATE `ClubExports` SET `Status` = IF(myfinal = 1, 'failed', 'queued'), `ErrorCode` = _Code WHERE `ExportID` = _ExportID;
    IF myfinal = 1 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT u.`UserID`, NULL, 'club_export_failed', _ExportID, LEFT(c.`ShortName`, 255)
            FROM `Users` u INNER JOIN `Clubs` c ON c.`ClubID` = myclub
            WHERE u.`UserID` = myby AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    END IF;
    COMMIT;
    SELECT 'export' AS _set, _ExportID AS `ExportID`, IF(myfinal = 1, 'failed', 'queued') AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'club_export_failed' AND n.`RefID` = _ExportID;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
