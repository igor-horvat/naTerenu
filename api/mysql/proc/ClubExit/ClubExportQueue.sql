USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportQueue`;
DELIMITER $$
CREATE PROCEDURE `ClubExportQueue`(
    IN  _ClubID        INT UNSIGNED,
    IN  _UserID        INT UNSIGNED,    -- the requester: a president of the club (the ZIP is built AS THEM)
    IN  _Kind          VARCHAR(10),     -- export | closing
    IN  _WithSensitive TINYINT,         -- 1 = the medical / criminal-record data and the sensitive-data log go in (logged as 'export')
    OUT _ExportID      INT UNSIGNED
)
MyProc:BEGIN
    -- THE ONE PLACE A CLUB'S EXPORT IS QUEUED (task 26): ClubExportRequest (the president, the console), ClubCloseAsk (the closing
    -- export) and AdminClubStatusSet -> closed (our admin's switch: the export for the club's first president). The jobs worker's
    -- minute job `club-exports` builds it (ClubExportClaim). Internal: no transaction of its own (the caller's), selects nothing; who
    -- may is the caller's business.
    SET _ExportID = 0;
    INSERT INTO `ClubExports` (`ClubID`, `Kind`, `WithSensitive`, `RequestedByUserID`, `RequestedByName`)
        VALUES (_ClubID, IF(_Kind = 'closing', 'closing', 'export'), IF(IFNULL(_WithSensitive, 0) = 1, 1, 0), NULLIF(_UserID, 0),
                IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), ''));
    SET _ExportID = LAST_INSERT_ID();
END $$
DELIMITER ;
