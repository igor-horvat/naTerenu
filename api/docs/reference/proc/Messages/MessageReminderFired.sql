USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessageReminderFired`;
DELIMITER $$
CREATE PROCEDURE `MessageReminderFired`(
    IN _ReminderID INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. Called by the reminder worker after it has delivered a 'message' queue
    -- row: the reminder is 'sent' (Status 1, SentAt UTC) from its first recipient on.
    -- No caller to check -- the worker is the server. Set 'reminder' with Changed 1
    -- only the first time, so the chat is told once that the card changed.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE mychanged INT DEFAULT 0;

    UPDATE `MessageReminders`
        SET `Status` = 1, `SentAt` = UTC_TIMESTAMP()
        WHERE `ReminderID` = _ReminderID AND `Status` = 0;
    SET mychanged = ROW_COUNT();

    SELECT 'reminder' AS _set, mr.`ReminderID`, mr.`MessageID`, m.`ConversationID`,
        IF(mychanged > 0, 1, 0) AS `Changed`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
           INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = m.`HouseholdID` AND hm2.`UserID` = cm2.`UserID`
          WHERE cm2.`ConversationID` = m.`ConversationID`) AS `MemberIDs`
    FROM `MessageReminders` mr
    INNER JOIN `Messages` m ON m.`MessageID` = mr.`MessageID`
    WHERE mr.`ReminderID` = _ReminderID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
