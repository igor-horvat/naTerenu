USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessageDelete`;
DELIMITER $$
CREATE PROCEDURE `MessageDelete`(
    IN _MessageID   BIGINT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    -- 1 = for everyone, 0 = for me.
    IN _ForEveryone TINYINT
)
MyProc:BEGIN
    -- DB 50. Long-press › Delete.
    --
    -- FOR ME: a MessageHidden row; nobody else's view changes. Any message I can see,
    -- system lines included.
    --
    -- FOR EVERYONE: my own message only (104216), never a system line (104231), and
    -- only within 24 HOURS of sending (104218) -- long enough to catch a message to
    -- the wrong chat the next morning, short enough that the family's record of what
    -- was agreed stays put. The row stays as "Message deleted": Body emptied, its
    -- photos (set 'files', for the API to delete after the commit), poll and
    -- reminder removed, the reminder's queued alerts cancelled. A message already
    -- deleted for everyone answers as if it had just been (the same answer twice).
    -- It stops counting toward the monthly quota (ModuleQuotaCheck counts IsDeleted = 0).
    --
    -- Set 'deleted': MessageID, ConversationID, ForEveryone, MemberIDs (who to tell:
    -- everybody in the chat for everyone, only my own phones for me).
    DECLARE mycode      INT DEFAULT 0;
    DECLARE myrollback  INT DEFAULT 0;
    DECLARE myconvid    INT UNSIGNED DEFAULT 0;
    DECLARE myfrom      INT UNSIGNED DEFAULT 0;
    DECLARE mykindmsg   VARCHAR(10) DEFAULT '';
    DECLARE myisdeleted TINYINT DEFAULT 0;
    DECLARE mysentat    DATETIME DEFAULT NULL;
    DECLARE myhouseid   INT UNSIGNED DEFAULT 0;
    DECLARE mykind      VARCHAR(10) DEFAULT '';
    DECLARE mycleared   BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    SELECT m.`ConversationID`, m.`FromUserID`, m.`Kind`, m.`IsDeleted`, m.`SentAt`
        INTO myconvid, myfrom, mykindmsg, myisdeleted, mysentat
        FROM `Messages` m WHERE m.`MessageID` = _MessageID LIMIT 1;
    IF myconvid = 0 THEN
        SET mycode = 104217;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ConversationAccessCheck`(myconvid, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- A message from before my history starts is not mine to see, so not to delete.
    SELECT cm.`ClearedUpToID` INTO mycleared
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = myconvid AND cm.`UserID` = _UserID;
    IF _MessageID <= mycleared THEN
        SET mycode = 104217;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
    CREATE TEMPORARY TABLE tmpDeleteFiles (`S3Key` VARCHAR(255) NOT NULL);

    IF IFNULL(_ForEveryone, 0) = 1 THEN
        IF myfrom <> _UserID THEN
            DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
            SET mycode = 104216;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        IF mykindmsg = 'system' THEN
            DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
            SET mycode = 104231;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;

        IF myisdeleted = 0 THEN
            -- SentAt is the server's NOW(), so the window is measured in the same clock.
            IF mysentat < DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN
                DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
                SET mycode = 104218;
                SELECT mycode AS exit_code;
                LEAVE MyProc;
            END IF;

            INSERT INTO tmpDeleteFiles (`S3Key`)
                SELECT mp.`S3Key` FROM `MessagePhotos` mp WHERE mp.`MessageID` = _MessageID;

            START TRANSACTION;
            UPDATE `ReminderQueue` q
                INNER JOIN `MessageReminders` mr ON mr.`ReminderID` = q.`RefID`
                SET q.`Status` = 4, q.`ClaimToken` = NULL
                WHERE q.`Kind` = 'message' AND q.`Status` IN (0, 1) AND mr.`MessageID` = _MessageID;
            -- Recipients, options and votes cascade.
            DELETE FROM `MessageReminders` WHERE `MessageID` = _MessageID;
            DELETE FROM `MessagePolls`     WHERE `MessageID` = _MessageID;
            DELETE FROM `MessagePhotos`    WHERE `MessageID` = _MessageID;
            UPDATE `Messages`
                SET `IsDeleted` = 1, `DeletedAt` = NOW(), `Body` = ''
                WHERE `MessageID` = _MessageID;
            IF myrollback = 1 THEN
                ROLLBACK;
                DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
                SET mycode = 104210;
                SELECT mycode AS exit_code;
                LEAVE MyProc;
            END IF;
            COMMIT;
        END IF;

        SELECT 'deleted' AS _set, _MessageID AS `MessageID`, myconvid AS `ConversationID`, 1 AS `ForEveryone`,
            (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
               FROM `ConversationMembers` cm2
               INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = myhouseid AND hm2.`UserID` = cm2.`UserID`
              WHERE cm2.`ConversationID` = myconvid) AS `MemberIDs`;
        SELECT 'files' AS _set, f.`S3Key` FROM tmpDeleteFiles f;
    ELSE
        INSERT IGNORE INTO `MessageHidden` (`MessageID`, `UserID`) VALUES (_MessageID, _UserID);
        SELECT 'deleted' AS _set, _MessageID AS `MessageID`, myconvid AS `ConversationID`, 0 AS `ForEveryone`,
            CAST(_UserID AS CHAR) AS `MemberIDs`;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
    SELECT mycode AS exit_code;
END $$
DELIMITER ;
