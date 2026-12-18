USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessageInsert`;
DELIMITER $$
CREATE PROCEDURE `MessageInsert`(
    IN  _ConversationID INT UNSIGNED,
    IN  _HouseholdID    INT UNSIGNED,
    IN  _UserID         INT UNSIGNED,
    IN  _Kind           VARCHAR(10),
    IN  _Body           VARCHAR(4000),
    IN  _ReplyToID      BIGINT UNSIGNED,
    OUT _MessageID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. One message row and what every new message changes, for every kind
    -- (MessageSend, MessagePhotosSend, MessagePollCreate, MessageReminderCreate and the
    -- 'system' lines of the group procs). Checks nothing and opens no transaction:
    -- the caller has done the access and quota checks and holds the transaction.
    --
    -- A reply must quote a message of the same conversation (and never a system
    -- line); anything else is dropped to "no quote" rather than refused.
    DECLARE myreply BIGINT UNSIGNED DEFAULT NULL;

    IF IFNULL(_ReplyToID, 0) > 0 THEN
        SELECT m.`MessageID` INTO myreply
            FROM `Messages` m
            WHERE m.`MessageID` = _ReplyToID
              AND m.`ConversationID` = _ConversationID
              AND m.`Kind` <> 'system'
            LIMIT 1;
    END IF;

    INSERT INTO `Messages` (`ConversationID`, `HouseholdID`, `FromUserID`, `Kind`, `Body`, `ReplyToMessageID`)
    VALUES (_ConversationID, _HouseholdID, _UserID, _Kind, IFNULL(_Body, ''), myreply);
    SET _MessageID = LAST_INSERT_ID();

    UPDATE `Conversations`
        SET `LastMessageAt` = NOW() WHERE `ConversationID` = _ConversationID;

    -- The sender has by definition read their own message. Without this their own
    -- send shows as one unread until they next open the thread.
    UPDATE `ConversationMembers`
        SET `LastReadMessageID` = _MessageID
        WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;

    -- A chat somebody deleted from their list comes back with the next message --
    -- for them, with only what is new (ClearedUpToID still hides the rest).
    UPDATE `ConversationMembers`
        SET `HiddenAt` = NULL
        WHERE `ConversationID` = _ConversationID AND `HiddenAt` IS NOT NULL;
END $$
DELIMITER ;
