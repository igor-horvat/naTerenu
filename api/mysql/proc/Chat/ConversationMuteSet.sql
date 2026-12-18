USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationMuteSet`;
DELIMITER $$
CREATE PROCEDURE `ConversationMuteSet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Muted          TINYINT
)
MyProc:BEGIN
    -- MUTED FOR ME (the bell crossed out; weAndMe's ConversationMuteSet; task 18): no push from this conversation, the count greyed. Any conversation
    -- I am in -- a guardian who cannot leave a conversation of their child's can mute it (rule 2). Set 'muted'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ConversationMembers` SET `IsMuted` = IF(IFNULL(_Muted, 0) = 1, 1, 0)
        WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
    SELECT 'muted' AS _set, _ConversationID AS `ConversationID`, IF(IFNULL(_Muted, 0) = 1, 1, 0) AS `IsMuted`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
