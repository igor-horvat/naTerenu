USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VotesTickDue`;
DELIMITER $$
CREATE PROCEDURE `VotesTickDue`()
MyProc:BEGIN
    -- THE MINUTE JOB `votes` (task 81; votes.step.ts): every vote whose start or end has come is opened or counted (VoteTickApply),
    -- and an open vote in its last 24 hours, past half its time, gets ITS ONE AUTOMATIC REMINDER to those who have not voted
    -- (VoteRemindApply; Votes.AutoRemindedAt) -- each vote in a transaction of its own, its row locked. A cast and a read tick the
    -- vote too, so the job is for the alerts on time. Idempotent: a second run does nothing.
    -- Sets: alerts [{ NotificationID, UserID, Type, RefID, Message, Push }] (`vote_result`, `vote_reminder`),
    --       summary { Votes, Reminded }.
    DECLARE mydone TINYINT UNSIGNED DEFAULT 0;
    DECLARE myid, mylock INT UNSIGNED DEFAULT 0;
    DECLARE myn, mypeople, myreminded INT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT v.`VoteID` FROM `Votes` v
        WHERE v.`Status` = 'called' AND v.`EndsAt` IS NOT NULL AND v.`FinishedAt` IS NULL
          AND (v.`StartsAt` <= UTC_TIMESTAMP() OR v.`EndsAt` <= UTC_TIMESTAMP())
        ORDER BY v.`VoteID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerrno = MYSQL_ERRNO;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VotesTickDue: error ', IFNULL(@myerrno, 0)));
        SELECT 118221 AS exit_code;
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
    DROP TEMPORARY TABLE IF EXISTS `tmpVotesDue`;
    CREATE TEMPORARY TABLE `tmpVotesDue` (`VoteID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    OPEN mycur;
    fetchLoop: LOOP
        FETCH mycur INTO myid;
        IF mydone = 1 THEN
            LEAVE fetchLoop;
        END IF;
        INSERT IGNORE INTO `tmpVotesDue` (`VoteID`) VALUES (myid);
    END LOOP;
    CLOSE mycur;
    SET mydone = 0;
    SELECT COUNT(*) INTO myn FROM `tmpVotesDue`;
    voteLoop: LOOP
        SET myid = 0;
        SELECT d.`VoteID` INTO myid FROM `tmpVotesDue` d ORDER BY d.`VoteID` LIMIT 1;
        IF IFNULL(myid, 0) = 0 THEN
            LEAVE voteLoop;
        END IF;
        DELETE FROM `tmpVotesDue` WHERE `VoteID` = myid;
        SET mydone = 0;
        START TRANSACTION;
        SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = myid FOR UPDATE;
        CALL `VoteTickApply`(myid);
        IF EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = myid AND v.`Mode` = 'vote' AND v.`Status` = 'called' AND v.`OpenedAt` IS NOT NULL
                       AND v.`FinishedAt` IS NULL AND v.`AutoRemindedAt` IS NULL AND v.`EndsAt` > UTC_TIMESTAMP()
                       AND v.`EndsAt` <= UTC_TIMESTAMP() + INTERVAL 24 HOUR
                       AND UTC_TIMESTAMP() >= v.`StartsAt` + INTERVAL (TIMESTAMPDIFF(SECOND, v.`StartsAt`, v.`EndsAt`) DIV 2) SECOND) THEN
            CALL `VoteRemindApply`(myid, 0, mypeople);
            SET myreminded = myreminded + 1;
        END IF;
        COMMIT;
    END LOOP;
    SELECT 'alerts' AS _set, a.`NotificationID`, a.`UserID`, a.`Type`, a.`RefID`, a.`Message`, a.`Push`
        FROM `tmpVoteTickAlerts` a ORDER BY a.`NotificationID`;
    SELECT 'summary' AS _set, myn AS `Votes`, myreminded AS `Reminded`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVotesDue`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
