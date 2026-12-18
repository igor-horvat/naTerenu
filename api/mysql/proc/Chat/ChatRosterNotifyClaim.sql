USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatRosterNotifyClaim`;
DELIMITER $$
CREATE PROCEDURE `ChatRosterNotifyClaim`(
    IN _Limit INT
)
MyProc:BEGIN
    -- THE MINUTE JOB chat-roster (task 18): the ConversationMemberLog rows nobody's phone has heard about yet, stamped as
    -- told. The worker sends 'conversations:changed' to each person's own socket room (their list re-reads; a removed person's
    -- open thread closes) -- whoever changed the roster (a member moved, a guardian link made or ended, a role given) did it
    -- through a route of another module, which knows nothing of the chat. Set 'changes' [{ UserID, ConversationID, Change }].
    DECLARE mylimit INT DEFAULT 500;
    SET mylimit = LEAST(GREATEST(IFNULL(_Limit, 500), 1), 5000);
    DROP TEMPORARY TABLE IF EXISTS tmpChatNotify;
    CREATE TEMPORARY TABLE tmpChatNotify (`LogID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO tmpChatNotify (`LogID`)
        SELECT l.`LogID` FROM `ConversationMemberLog` l WHERE l.`NotifiedAt` IS NULL ORDER BY l.`LogID` LIMIT mylimit;
    UPDATE `ConversationMemberLog` l INNER JOIN tmpChatNotify t ON t.`LogID` = l.`LogID` SET l.`NotifiedAt` = NOW();
    SELECT 'changes' AS _set, l.`UserID`, l.`ConversationID`, l.`Change`
        FROM `ConversationMemberLog` l INNER JOIN tmpChatNotify t ON t.`LogID` = l.`LogID`
        WHERE l.`UserID` IS NOT NULL
        ORDER BY l.`LogID`;
    DROP TEMPORARY TABLE IF EXISTS tmpChatNotify;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
