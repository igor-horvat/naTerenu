USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteTick`;
DELIMITER $$
CREATE PROCEDURE `VoteTick`(
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- A READ'S TICK (task 81): VoteTickApply in a transaction of its own, the vote's row locked -- called by VoteGet, VoteMineGet and
    -- VoteChainGet BEFORE they read, so a vote whose end has come is counted before anybody looks (and the result is the same for
    -- everybody). Leaves tmpVoteTickAlerts (empty, or the `vote_result` alerts it made) for the caller's 'tickAlerts' set. An error
    -- rolls back and is logged without values; the read goes on. Internal: selects nothing.
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerrno = MYSQL_ERRNO;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VoteTick: error ', IFNULL(@myerrno, 0)));
    END;
    CREATE TEMPORARY TABLE IF NOT EXISTS `tmpVoteTickAlerts` (
        `NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `UserID`         int(11) UNSIGNED NOT NULL,
        `Type`           varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
        `RefID`          int(11) UNSIGNED NOT NULL,
        `Message`        varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Push`           tinyint(1) UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    DELETE FROM `tmpVoteTickAlerts`;
    IF NOT EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Status` = 'called' AND v.`EndsAt` IS NOT NULL
                       AND ((v.`OpenedAt` IS NULL AND v.`StartsAt` <= UTC_TIMESTAMP()) OR (v.`FinishedAt` IS NULL AND v.`EndsAt` <= UTC_TIMESTAMP()))) THEN
        LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT v.`VoteID` INTO myid FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    CALL `VoteTickApply`(_VoteID);
    COMMIT;
END $$

DELIMITER ;
