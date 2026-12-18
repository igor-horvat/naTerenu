USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationHide`;
DELIMITER $$
CREATE PROCEDURE `ConversationHide`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. "Delete chat" -- for me only. The chat leaves my list and its history
    -- is gone for me (ClearedUpToID = the newest message now); nobody else's view
    -- changes, I stay a member, and the next message brings it back with only what
    -- is new (MessageInsert clears HiddenAt). Never the family chat (104213).
    -- My read marker is left alone, so deleting a chat sends nobody a ✓✓.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';
    DECLARE mylast    BIGINT UNSIGNED DEFAULT 0;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mykind = 'family' THEN
        SET mycode = 104213;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mylast
        FROM `Messages` m WHERE m.`ConversationID` = _ConversationID;

    UPDATE `ConversationMembers`
        SET `ClearedUpToID` = GREATEST(`ClearedUpToID`, mylast), `HiddenAt` = NOW()
        WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;

    -- The "delete for me" rows of what is now cleared anyway.
    DELETE mh FROM `MessageHidden` mh
        INNER JOIN `Messages` m ON m.`MessageID` = mh.`MessageID`
        WHERE mh.`UserID` = _UserID AND m.`ConversationID` = _ConversationID AND m.`MessageID` <= mylast;

    SELECT 'hidden' AS _set, _ConversationID AS `ConversationID`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
