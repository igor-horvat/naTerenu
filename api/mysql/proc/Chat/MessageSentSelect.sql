USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessageSentSelect`;
DELIMITER $$
CREATE PROCEDURE `MessageSentSelect`(
    IN _MessageID BIGINT UNSIGNED
)
MyProc:BEGIN
    -- The 'message' set of every send (task 18; weAndMe's MessageSend shape): the new row (Body = CIPHERTEXT: the API
    -- decrypts it for the answer and the socket, never logs it), and who gets it -- MemberIDs = the conversation's OPEN rows
    -- (the socket, the list), MutedIDs = who gets no push from it. Internal: called by the send procs after their COMMIT.
    SELECT 'message' AS _set,
        m.`MessageID`, m.`ConversationID`, m.`ClubID`, m.`FromUserID`, m.`FromName`, m.`Kind`, m.`Body`, m.`ReplyToMessageID`, m.`SentAt`,
        c.`Kind` AS `ConversationKind`, c.`Title` AS `ConversationTitle`, cl.`ShortName` AS `ClubName`,
        (SELECT GROUP_CONCAT(cm.`UserID` ORDER BY cm.`UserID`) FROM `ConversationMembers` cm
          WHERE cm.`ConversationID` = m.`ConversationID` AND cm.`LeftAt` IS NULL) AS `MemberIDs`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = m.`ConversationID` AND cm2.`LeftAt` IS NULL AND cm2.`IsMuted` = 1) AS `MutedIDs`
    FROM `Messages` m
    INNER JOIN `Conversations` c ON c.`ConversationID` = m.`ConversationID`
    INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
    WHERE m.`MessageID` = _MessageID;
END $$

DELIMITER ;
