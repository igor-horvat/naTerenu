USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessageInsert`;
DELIMITER $$
CREATE PROCEDURE `MessageInsert`(
    IN  _ConversationID INT UNSIGNED,
    IN  _ClubID         INT UNSIGNED,
    IN  _UserID         INT UNSIGNED,   -- NULL / 0 for a system line
    IN  _Kind           VARCHAR(10),
    IN  _Body           TEXT,           -- CIPHERTEXT for text / photos / poll (the API encrypted it); 'event:payload' for system
    IN  _ReplyToID      BIGINT UNSIGNED,
    OUT _MessageID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- THE ONE INSERT OF A MESSAGE (weAndMe's MessageInsert; task 18): every kind -- MessageSend, MessagePhotosSend,
    -- MessagePollCreate and the system lines of the conversation procs. Checks nothing and opens no transaction: the caller
    -- asked ConversationAccessCheck and holds the transaction. A reply quotes a message of the same conversation (never a
    -- system line), else no quote. The sender has read their own message; a chat somebody hid comes back.
    DECLARE myreply BIGINT UNSIGNED DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    IF IFNULL(_ReplyToID, 0) > 0 THEN
        SELECT m.`MessageID` INTO myreply FROM `Messages` m
            WHERE m.`MessageID` = _ReplyToID AND m.`ConversationID` = _ConversationID AND m.`Kind` <> 'system' LIMIT 1;
    END IF;
    IF IFNULL(_UserID, 0) > 0 THEN
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    END IF;
    INSERT INTO `Messages` (`ConversationID`, `ClubID`, `FromUserID`, `FromName`, `Kind`, `Body`, `ReplyToMessageID`)
        VALUES (_ConversationID, _ClubID, NULLIF(_UserID, 0), IFNULL(myname, ''), _Kind, IFNULL(_Body, ''), myreply);
    SET _MessageID = LAST_INSERT_ID();
    UPDATE `Conversations` SET `LastMessageAt` = NOW() WHERE `ConversationID` = _ConversationID;
    IF IFNULL(_UserID, 0) > 0 THEN
        UPDATE `ConversationMembers` SET `LastReadMessageID` = _MessageID
            WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
    END IF;
    UPDATE `ConversationMembers` SET `HiddenAt` = NULL
        WHERE `ConversationID` = _ConversationID AND `HiddenAt` IS NOT NULL;
END $$

DELIMITER ;
