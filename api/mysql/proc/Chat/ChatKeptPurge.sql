USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatKeptPurge`;
DELIMITER $$
CREATE PROCEDURE `ChatKeptPurge`()
MyProc:BEGIN
    -- RULE 8's END: THE 90-DAY COPIES WHOSE TIME HAS PASSED ARE REMOVED (the daily step chat-kept-purge; task 18): the
    -- MessageKept row, and the message's pictures and poll that stayed hidden for it -- unless a REPORT still names the
    -- message (rule 7: the report keeps them). The log of openings (MessageKeptOpens) stays. Idempotent. Sets: files
    -- [{ S3Key }] (the API deletes them; the S3 sweep would too), summary { Purged, Files }.
    DECLARE mypurged INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ChatKeptPurge: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS tmpKeptGone;
    CREATE TEMPORARY TABLE tmpKeptGone (`KeptID` INT UNSIGNED NOT NULL PRIMARY KEY, `MessageID` BIGINT UNSIGNED NOT NULL, `Reported` TINYINT UNSIGNED NOT NULL) ENGINE=MEMORY;
    INSERT INTO tmpKeptGone (`KeptID`, `MessageID`, `Reported`)
        SELECT k.`KeptID`, k.`MessageID`, IF(EXISTS (SELECT 1 FROM `MessageReports` r WHERE r.`MessageID` = k.`MessageID`), 1, 0)
        FROM `MessageKept` k WHERE k.`KeptUntil` <= NOW();
    SELECT COUNT(*) INTO mypurged FROM tmpKeptGone;
    DROP TEMPORARY TABLE IF EXISTS tmpKeptFiles;
    CREATE TEMPORARY TABLE tmpKeptFiles (`S3Key` VARCHAR(255) NOT NULL);
    START TRANSACTION;
    INSERT INTO tmpKeptFiles (`S3Key`)
        SELECT mp.`S3Key` FROM `MessagePhotos` mp INNER JOIN tmpKeptGone g ON g.`MessageID` = mp.`MessageID` AND g.`Reported` = 0;
    DELETE mp FROM `MessagePhotos` mp INNER JOIN tmpKeptGone g ON g.`MessageID` = mp.`MessageID` AND g.`Reported` = 0;
    DELETE pl FROM `MessagePolls` pl INNER JOIN tmpKeptGone g ON g.`MessageID` = pl.`MessageID`;
    DELETE k FROM `MessageKept` k INNER JOIN tmpKeptGone g ON g.`KeptID` = k.`KeptID`;
    COMMIT;
    SELECT 'files' AS _set, f.`S3Key` FROM tmpKeptFiles f;
    SELECT 'summary' AS _set, mypurged AS `Purged`, (SELECT COUNT(*) FROM tmpKeptFiles) AS `Files`;
    DROP TEMPORARY TABLE IF EXISTS tmpKeptGone;
    DROP TEMPORARY TABLE IF EXISTS tmpKeptFiles;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
