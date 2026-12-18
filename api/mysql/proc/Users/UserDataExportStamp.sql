USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserDataExportStamp`;
DELIMITER $$
CREATE PROCEDURE `UserDataExportStamp`(
    IN _UserID INT UNSIGNED)
MyProc:BEGIN
    -- Records that a data export was taken for this person, by stamping ExportedAt
    -- on their open deletion request(s).
    --
    -- A separate proc rather than a write inside UserDataExportGet, which is
    -- documented READ ONLY and is called on paths that have nothing to do with a
    -- deletion (a plain Art. 15 access request from somebody who is staying). The
    -- caller decides whether an export counts as the export-first evidence.
    --
    -- No open request means nothing to stamp, and that is not an error -- most
    -- exports are taken by people who are not leaving. The consequence is simply
    -- that AdminUserErase will still refuse: file the request row first, then
    -- export, then erase.
    --
    -- Only the FIRST stamp is kept. A second export does not move the date; the
    -- question ExportedAt answers is "did a record exist before the erasure",
    -- and the earliest yes is the honest one.
    --
    -- Exit codes: 0 ok, always.
    -- Returns data[0] = { StampedRows }, data[1] = exit_code.

    DECLARE mycode INT DEFAULT 0;

    UPDATE DataDeletionRequests
        SET `ExportedAt` = NOW()
        WHERE `UserID` = _UserID AND `Status` = 0 AND `ExportedAt` IS NULL;

    SELECT ROW_COUNT() AS StampedRows;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
