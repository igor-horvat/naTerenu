USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessageReminderCancel`;
DELIMITER $$
CREATE PROCEDURE `MessageReminderCancel`(
    IN _ReminderID INT UNSIGNED,
    IN _UserID     INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. Cancel a chat reminder before it goes off -- only who made it (104227),
    -- only while pending (104228). Its queued alerts are withdrawn (ReminderQueue
    -- Status 4, ReminderQueueCancel's rule inline); the card stays in the chat as
    -- "cancelled". Set 'reminder': who to tell.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE mymsgid    BIGINT UNSIGNED DEFAULT 0;
    DECLARE mystatus   TINYINT DEFAULT 0;
    DECLARE myconvid   INT UNSIGNED DEFAULT 0;
    DECLARE myfrom     INT UNSIGNED DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    SELECT mr.`MessageID`, mr.`Status`, m.`ConversationID`, m.`FromUserID`
        INTO mymsgid, mystatus, myconvid, myfrom
        FROM `MessageReminders` mr
        INNER JOIN `Messages` m ON m.`MessageID` = mr.`MessageID`
        WHERE mr.`ReminderID` = _ReminderID LIMIT 1;
    IF myconvid = 0 THEN
        SET mycode = 104230;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ConversationAccessCheck`(myconvid, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myfrom <> _UserID THEN
        SET mycode = 104227;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mystatus <> 0 THEN
        SET mycode = 104228;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    UPDATE `ReminderQueue`
        SET `Status` = 4, `ClaimToken` = NULL
        WHERE `Kind` = 'message' AND `RefID` = _ReminderID AND `Status` IN (0, 1);
    UPDATE `MessageReminders`
        SET `Status` = 2, `CancelledAt` = UTC_TIMESTAMP()
        WHERE `ReminderID` = _ReminderID;
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'reminder' AS _set, _ReminderID AS `ReminderID`, mymsgid AS `MessageID`, myconvid AS `ConversationID`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
           INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = myhouseid AND hm2.`UserID` = cm2.`UserID`
          WHERE cm2.`ConversationID` = myconvid) AS `MemberIDs`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
