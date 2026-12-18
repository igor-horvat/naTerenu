USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessageReminderCreate`;
DELIMITER $$
CREATE PROCEDURE `MessageReminderCreate`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Text           VARCHAR(300),
    -- UTC, worked out on the phone from the time the person picked.
    IN _RemindAt       DATETIME,
    -- A JSON array of UserIDs in this chat; NULL or '[]' = everybody in it (the
    -- maker included).
    IN _RecipientIDs   VARCHAR(2000)
)
MyProc:BEGIN
    -- DB 50. "Remind…" in a chat: a 'reminder' message (the text is its Body) that
    -- alerts the chosen people at RemindAt. Delivered by the ONE reminder path: one
    -- ReminderQueue row per recipient (Kind 'message', RefID = ReminderID), drained
    -- every five minutes into the alert 'message_reminder'. The time must be in the
    -- future and within a year (104225); everybody it is for must be in the chat
    -- (104226). One message of the quota. Set 'message' (MessageSend's shape).
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE myforall   TINYINT DEFAULT 1;
    DECLARE mycount    INT DEFAULT 0;
    DECLARE mybad      INT DEFAULT 0;
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mynewid    BIGINT UNSIGNED DEFAULT 0;
    DECLARE myremid    INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(TRIM(_Text), '') = '' THEN
        SET mycode = 104203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _RemindAt IS NULL OR _RemindAt <= UTC_TIMESTAMP()
       OR _RemindAt > DATE_ADD(UTC_TIMESTAMP(), INTERVAL 366 DAY) THEN
        SET mycode = 104225;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _RecipientIDs IS NOT NULL AND JSON_VALID(_RecipientIDs) = 0 THEN
        SET mycode = 104226;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpRemindFor;
    CREATE TEMPORARY TABLE tmpRemindFor (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    IF _RecipientIDs IS NOT NULL THEN
        INSERT IGNORE INTO tmpRemindFor (`UserID`)
            SELECT j.`uid` FROM JSON_TABLE(_RecipientIDs, '$[*]' COLUMNS (`uid` INT UNSIGNED PATH '$')) j
            WHERE j.`uid` IS NOT NULL AND j.`uid` > 0;
    END IF;
    SELECT COUNT(*) INTO mycount FROM tmpRemindFor;

    IF mycount = 0 THEN
        SET myforall = 1;
        INSERT INTO tmpRemindFor (`UserID`)
            SELECT cm.`UserID` FROM `ConversationMembers` cm
            INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = myhouseid AND hm.`UserID` = cm.`UserID`
            WHERE cm.`ConversationID` = _ConversationID;
    ELSE
        SET myforall = 0;
        SELECT COUNT(*) INTO mybad
            FROM tmpRemindFor t
            LEFT JOIN `ConversationMembers` cm ON cm.`ConversationID` = _ConversationID AND cm.`UserID` = t.`UserID`
            LEFT JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = myhouseid AND hm.`UserID` = t.`UserID`
            WHERE cm.`UserID` IS NULL OR hm.`UserID` IS NULL;
        IF mybad > 0 THEN
            DROP TEMPORARY TABLE IF EXISTS tmpRemindFor;
            SET mycode = 104226;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'messages', myenabled, myallowed);
    IF myallowed = 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpRemindFor;
        SET mycode = 103302;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'reminder', TRIM(_Text), NULL, mynewid);
    INSERT INTO `MessageReminders` (`MessageID`, `RemindAt`, `ForAll`)
        VALUES (mynewid, _RemindAt, myforall);
    SET myremid = LAST_INSERT_ID();
    INSERT INTO `MessageReminderRecipients` (`ReminderID`, `UserID`)
        SELECT myremid, t.`UserID` FROM tmpRemindFor t;
    -- ReminderQueueAdd's rule inline (INSERT IGNORE on UK_ReminderQueue_Once): a proc
    -- called from here would hand its own exit_code set to the client mid-answer.
    INSERT IGNORE INTO `ReminderQueue` (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
        SELECT 'message', myremid, myhouseid, t.`UserID`, _RemindAt, 'push' FROM tmpRemindFor t;
    DROP TEMPORARY TABLE IF EXISTS tmpRemindFor;
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'message' AS _set,
        m.`MessageID`, m.`ConversationID`, m.`HouseholdID`, m.`FromUserID`, m.`Kind`,
        m.`Body`, m.`ReplyToMessageID`, m.`SentAt`,
        (SELECT GROUP_CONCAT(cm.`UserID` ORDER BY cm.`UserID`)
           FROM `ConversationMembers` cm
           INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = m.`HouseholdID` AND hm.`UserID` = cm.`UserID`
          WHERE cm.`ConversationID` = m.`ConversationID`) AS `MemberIDs`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = m.`ConversationID` AND cm2.`IsMuted` = 1) AS `MutedIDs`
        FROM `Messages` m WHERE m.`MessageID` = mynewid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
