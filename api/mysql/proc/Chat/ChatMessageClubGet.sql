USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatMessageClubGet`;
DELIMITER $$
CREATE PROCEDURE `ChatMessageClubGet`(
    IN _MessageID BIGINT UNSIGNED,
    IN _UserID    INT UNSIGNED
)
MyProc:BEGIN
    -- The club of a message the caller can see (task 18): the API seals a report's note for 'chat-report:<ClubID>' before
    -- MessageReportCreate. Through ConversationAccessCheck; anything else 117816 (403). Set 'message' { MessageID, ClubID }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myconv, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT m.`ConversationID` INTO myconv FROM `Messages` m WHERE m.`MessageID` = _MessageID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'message' AS _set, _MessageID AS `MessageID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
