USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationHide`;
DELIMITER $$
CREATE PROCEDURE `ConversationHide`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- "DELETE CHAT" FOR ME (weAndMe's ConversationHide; task 18): off my list with its history (ClearedUpToID = the newest),
    -- I stay in it, the next message brings it back. Only a direct chat or one people made (custom / player): a system
    -- conversation is never hidden (117827). The club's copy is untouched. Set 'hidden'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylast BIGINT UNSIGNED DEFAULT 0;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind NOT IN ('direct', 'custom', 'player') THEN
        SELECT 117827 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mylast FROM `Messages` m WHERE m.`ConversationID` = _ConversationID;
    UPDATE `ConversationMembers` SET `ClearedUpToID` = GREATEST(`ClearedUpToID`, mylast), `HiddenAt` = NOW()
        WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
    DELETE mh FROM `MessageHidden` mh INNER JOIN `Messages` m ON m.`MessageID` = mh.`MessageID`
        WHERE mh.`UserID` = _UserID AND m.`ConversationID` = _ConversationID AND m.`MessageID` <= mylast;
    SELECT 'hidden' AS _set, _ConversationID AS `ConversationID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
