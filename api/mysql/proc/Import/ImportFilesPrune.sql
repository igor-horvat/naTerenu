USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ImportFilesPrune`;
DELIMITER $$
CREATE PROCEDURE `ImportFilesPrune`()
MyProc:BEGIN
    -- THE KEPT IMPORT FILES DO NOT STAY (task 09; the jobs worker's daily step import-files-prune).
    -- A members file holds every member's data, OIBs included, in the clear:
    --   * a batch never applied is 'abandoned' 7 days after its upload, and its key is cleared;
    --   * an applied batch loses its key 90 days after the import (the log's row and its counts
    --     stay; the refused rows can no longer be downloaded).
    -- A cleared key is no longer in S3ReferencedKeysGet, so the nightly S3 sweep deletes the object.
    -- No actor: called by the job. Idempotent.
    -- Sets: (unnamed) { Abandoned, Cleared }.
    DECLARE myabandoned, mycleared INT DEFAULT 0;
    UPDATE `ImportBatches` SET `Status` = 'abandoned', `FileS3Key` = NULL
        WHERE `Status` IN ('uploaded', 'checked') AND `CreatedAt` < NOW() - INTERVAL 7 DAY;
    SET myabandoned = ROW_COUNT();
    UPDATE `ImportBatches` SET `FileS3Key` = NULL
        WHERE `Status` = 'applied' AND `FileS3Key` IS NOT NULL AND `AppliedAt` < NOW() - INTERVAL 90 DAY;
    SET mycleared = ROW_COUNT();
    SELECT myabandoned AS `Abandoned`, mycleared AS `Cleared`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
