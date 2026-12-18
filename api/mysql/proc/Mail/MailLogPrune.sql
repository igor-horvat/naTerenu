USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MailLogPrune`;
DELIMITER $$
CREATE PROCEDURE `MailLogPrune`()
MyProc:BEGIN
    -- Retention for the mail log (DB 29): rows older than 12 months go, nightly
    -- (MailLogPruneWorker). Long enough for any support question about a mail; a
    -- record of every address we wrote to kept for ever is not.
    DELETE FROM `MailLog` WHERE `DateLC` < NOW() - INTERVAL 12 MONTH;
    SELECT ROW_COUNT() AS `Deleted`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
