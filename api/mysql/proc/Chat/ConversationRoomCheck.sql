USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationRoomCheck`;
DELIMITER $$
CREATE PROCEDURE `ConversationRoomCheck`(
    IN _UserID         INT UNSIGNED,
    IN _ConversationID INT UNSIGNED
)
MyProc:BEGIN
    -- MAY THIS SOCKET JOIN THE CONVERSATION'S ROOM (conv:<id>; task 18)? Exactly ConversationAccessCheck's read rule: the
    -- realtime gateway asks it when an open thread joins the room; at every emit it drops the sockets of people who are no
    -- longer in the conversation. Set 'room' { Allowed }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    SELECT 'room' AS _set, IF(mycode = 0, 1, 0) AS `Allowed`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
