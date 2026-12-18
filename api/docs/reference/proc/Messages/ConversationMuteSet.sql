USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationMuteSet`;
DELIMITER $$
CREATE PROCEDURE `ConversationMuteSet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Muted          TINYINT
)
MyProc:BEGIN
    -- DB 50. 🔕 for me: no push from this chat (MessageSend's MutedIDs), and the app
    -- greys its unread count and leaves it out of the total. Any chat, the family's
    -- included. Set 'muted'.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `ConversationMembers`
        SET `IsMuted` = IF(IFNULL(_Muted, 0) = 1, 1, 0)
        WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;

    SELECT 'muted' AS _set, _ConversationID AS `ConversationID`, IF(IFNULL(_Muted, 0) = 1, 1, 0) AS `IsMuted`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
