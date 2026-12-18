USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationsGet`;
DELIMITER $$
CREATE PROCEDURE `ConversationsGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- The caller's conversations in this household -- the family chat first, then
    -- newest activity first -- with the unread count and a preview.
    --
    -- The unread count is one comparison against LastReadMessageID, not a join to
    -- a read-receipt table. A family thread does not need to know which of four
    -- people has seen which of nine hundred messages.
    --
    -- DB 50: only chats the caller is IN (a group without them does not exist for
    -- them), minus the ones they deleted from their list (HiddenAt, until the next
    -- message). The preview and the count see what the caller sees: nothing up to
    -- ClearedUpToID, nothing they deleted for themselves, no system line counted as
    -- unread, a message deleted for everyone as LastIsDeleted with no text. The app
    -- words the preview from LastKind.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole INT DEFAULT -1;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h
            ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
        LIMIT 1;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT
        x.`ConversationID`, x.`HouseholdID`, x.`Kind`, x.`Title`, x.`Emoji`, x.`HasPhoto`, x.`PhotoVersion`,
        x.`CreatedByUserID`, x.`LastMessageAt`, x.`LastReadMessageID`, x.`IsMuted`, x.`UnreadCount`,
        lm.`MessageID` AS `LastMessageID`, lm.`Kind` AS `LastKind`,
        IF(IFNULL(lm.`IsDeleted`, 0) = 1, '', LEFT(lm.`Body`, 200)) AS `LastBody`,
        lm.`FromUserID` AS `LastFromUserID`, IFNULL(lm.`IsDeleted`, 0) AS `LastIsDeleted`,
        x.`MemberIDs`
    FROM (
        SELECT
            c.`ConversationID`, c.`HouseholdID`, c.`Kind`, c.`Title`, c.`Emoji`,
            IF(c.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
            -- The first 8 characters of the file name (a uuid): a replaced photo is a new URL.
            IFNULL(LEFT(SUBSTRING_INDEX(c.`PhotoS3Key`, '/', -1), 8), '') AS `PhotoVersion`, c.`CreatedByUserID`, c.`LastMessageAt`,
            cm.`LastReadMessageID`, cm.`IsMuted`,
            (SELECT COUNT(*) FROM `Messages` m
              WHERE m.`ConversationID` = c.`ConversationID`
                AND m.`MessageID` > GREATEST(cm.`LastReadMessageID`, cm.`ClearedUpToID`)
                AND m.`IsDeleted` = 0
                AND m.`Kind` <> 'system'
                -- Your own messages are never unread to you.
                AND m.`FromUserID` <> _UserID
                AND NOT EXISTS (SELECT 1 FROM `MessageHidden` mh
                                 WHERE mh.`MessageID` = m.`MessageID` AND mh.`UserID` = _UserID)) AS `UnreadCount`,
            (SELECT MAX(m2.`MessageID`) FROM `Messages` m2
              WHERE m2.`ConversationID` = c.`ConversationID`
                AND m2.`MessageID` > cm.`ClearedUpToID`
                AND NOT EXISTS (SELECT 1 FROM `MessageHidden` mh2
                                 WHERE mh2.`MessageID` = m2.`MessageID` AND mh2.`UserID` = _UserID)) AS `LastID`,
            IFNULL((SELECT GROUP_CONCAT(y.`UserID` ORDER BY y.`UserID`)
                      FROM `ConversationMembers` y
                      INNER JOIN `HouseholdMembers` yh
                          ON yh.`HouseholdID` = c.`HouseholdID` AND yh.`UserID` = y.`UserID`
                     WHERE y.`ConversationID` = c.`ConversationID`), '') AS `MemberIDs`
        FROM `Conversations` c
        INNER JOIN `ConversationMembers` cm
            ON cm.`ConversationID` = c.`ConversationID` AND cm.`UserID` = _UserID
        WHERE c.`HouseholdID` = _HouseholdID
          AND cm.`HiddenAt` IS NULL
    ) x
    LEFT JOIN `Messages` lm ON lm.`MessageID` = x.`LastID`
    ORDER BY (x.`Kind` = 'family') DESC, x.`LastMessageAt` DESC, x.`ConversationID` DESC;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
