USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteTickApply`;
DELIMITER $$
CREATE PROCEDURE `VoteTickApply`(
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A VOTE'S CLOCK (task 81): opens it once its start has come (VoteOpenApply) and counts it once its end has come
    -- (VoteFinishApply) -- so nothing waits for the minute job: a cast, a read of the vote and the job all call this first. The alerts
    -- it makes (`vote_result`) are left in tmpVoteTickAlerts (made here when missing) for the caller to hand on.
    -- MUST BE CALLED INSIDE THE CALLER'S TRANSACTION WITH THE VOTE'S ROW LOCKED. Internal: selects nothing.
    CREATE TEMPORARY TABLE IF NOT EXISTS `tmpVoteTickAlerts` (
        `NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `UserID`         int(11) UNSIGNED NOT NULL,
        `Type`           varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
        `RefID`          int(11) UNSIGNED NOT NULL,
        `Message`        varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Push`           tinyint(1) UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    CALL `VoteOpenApply`(_VoteID);
    CALL `VoteFinishApply`(_VoteID);
END $$

DELIMITER ;
