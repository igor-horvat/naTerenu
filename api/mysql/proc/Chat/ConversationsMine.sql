USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationsMine`;
DELIMITER $$
CREATE PROCEDURE `ConversationsMine`(
    IN _UserID     INT UNSIGNED,
    IN _OnlyClubID INT UNSIGNED       -- 0 = every club ("Poruke" with its filter per club)
)
MyProc:BEGIN
    -- "PORUKE" (PLAN §2.3; task 18; weAndMe's ConversationsGet over clubs): the conversations the caller has an OPEN row in
    -- -- nothing else, whatever their role (rule 9) --, newest activity first, with the unread count and the last message
    -- (LastBody = CIPHERTEXT, decrypted by the API; a deleted one has none). Not listed: a conversation hidden for me (until
    -- its next message), and -- while a club is in setup -- every conversation of it where I am not staff (PLAN §1.4: nothing
    -- for parents before the club starts). DisplayName names it for me: the group's / custom title, the other person of a
    -- direct chat, the player of a "Poruka igraču i roditeljima". Set 'conversations'.
    SELECT 'conversations' AS _set,
        c.`ConversationID`, c.`ClubID`, cl.`ShortName` AS `ClubName`, c.`Kind`, c.`Title`, c.`GroupID`, c.`ForMemberID`,
        c.`HasMinors`, IF(c.`ClosedAt` IS NULL, 0, 1) AS `Closed`, c.`LastMessageAt`, cm.`IsMuted`, cm.`Standing` AS `MyStanding`,
        CASE c.`Kind`
            WHEN 'direct' THEN IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `ConversationMembers` o
                                         INNER JOIN `Users` u ON u.`UserID` = o.`UserID`
                                        WHERE o.`ConversationID` = c.`ConversationID` AND o.`UserID` <> _UserID
                                        ORDER BY o.`LeftAt` IS NULL DESC LIMIT 1), '')
            WHEN 'player' THEN IFNULL((SELECT TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) FROM `ClubMembers` m WHERE m.`MemberID` = c.`ForMemberID`), '')
            ELSE c.`Title`
        END AS `DisplayName`,
        (SELECT o2.`UserID` FROM `ConversationMembers` o2 WHERE c.`Kind` = 'direct' AND o2.`ConversationID` = c.`ConversationID`
           AND o2.`UserID` <> _UserID LIMIT 1) AS `OtherUserID`,
        (SELECT COUNT(*) FROM `ConversationMembers` n WHERE n.`ConversationID` = c.`ConversationID` AND n.`LeftAt` IS NULL) AS `MemberCount`,
        (SELECT COUNT(*) FROM `Messages` m
          WHERE m.`ConversationID` = c.`ConversationID`
            AND m.`MessageID` > GREATEST(cm.`LastReadMessageID`, cm.`ClearedUpToID`)
            AND m.`IsDeleted` = 0 AND m.`Kind` <> 'system' AND NOT (m.`FromUserID` <=> _UserID)
            AND NOT EXISTS (SELECT 1 FROM `MessageHidden` mh WHERE mh.`MessageID` = m.`MessageID` AND mh.`UserID` = _UserID)) AS `UnreadCount`,
        lm.`MessageID` AS `LastMessageID`, lm.`Kind` AS `LastKind`, IF(IFNULL(lm.`IsDeleted`, 0) = 1, '', lm.`Body`) AS `LastBody`,
        lm.`FromUserID` AS `LastFromUserID`, lm.`FromName` AS `LastFromName`, IFNULL(lm.`IsDeleted`, 0) AS `LastIsDeleted`
    FROM `ConversationMembers` cm
    INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID`
    INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
    LEFT JOIN `Messages` lm ON lm.`MessageID` = (
        SELECT MAX(m2.`MessageID`) FROM `Messages` m2
         WHERE m2.`ConversationID` = c.`ConversationID` AND m2.`MessageID` > cm.`ClearedUpToID`
           AND NOT EXISTS (SELECT 1 FROM `MessageHidden` mh2 WHERE mh2.`MessageID` = m2.`MessageID` AND mh2.`UserID` = _UserID))
    WHERE cm.`UserID` = _UserID AND cm.`LeftAt` IS NULL AND cm.`HiddenAt` IS NULL
      AND (IFNULL(_OnlyClubID, 0) = 0 OR c.`ClubID` = _OnlyClubID)
      AND cl.`Status` <> 'requested'
      AND (cl.`Status` <> 'setup' OR cm.`Standing` = 'staff')
      -- task 26: a CLOSED club's conversations are gone for its members and parents (PLAN §3.1); its staff keep reading them
      AND (cl.`Status` <> 'closed' OR cm.`Standing` = 'staff')
    ORDER BY IFNULL(c.`LastMessageAt`, c.`CreatedAt`) DESC, c.`ConversationID` DESC;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
