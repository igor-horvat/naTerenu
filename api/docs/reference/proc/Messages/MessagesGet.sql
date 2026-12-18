USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessagesGet`;
DELIMITER $$
CREATE PROCEDURE `MessagesGet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    -- Paging is by id, not by offset: an OFFSET page shifts under the reader
    -- every time somebody sends a message mid-scroll. 0 means "from the newest".
    IN _BeforeID       BIGINT UNSIGNED,
    IN _Limit          INT
)
MyProc:BEGIN
    -- One conversation's messages, newest first, and the read marker moved up.
    --
    -- DB 50: named sets (pickSet). 'messages' is the page -- what the caller may
    -- see: after their ClearedUpToID (a deleted chat, or a group they joined
    -- later), without what they deleted for themselves; a message deleted for
    -- everyone stays in its place with no text. Then what hangs off the page:
    -- 'photos' (ids only -- the files are streamed by MessagePhotoGet), 'polls',
    -- 'pollOptions', 'pollVotes' (who chose what: not anonymous), 'reminders',
    -- 'reminderRecipients'; 'reads' (how far each OTHER member has read, for ✓✓)
    -- and 'read' when this read moved the caller's own marker.
    --
    -- Times that are UTC in the table (CloseAt, ClosedAt, RemindAt, SentAt of a
    -- reminder) come back as ISO strings ending in Z, so no layer reads them as
    -- local time.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycleared  BIGINT UNSIGNED DEFAULT 0;
    DECLARE myoldread  BIGINT UNSIGNED DEFAULT 0;
    DECLARE mynewest   BIGINT UNSIGNED DEFAULT 0;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT cm.`ClearedUpToID`, cm.`LastReadMessageID` INTO mycleared, myoldread
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID;

    DROP TEMPORARY TABLE IF EXISTS tmpMsgPage;
    CREATE TEMPORARY TABLE tmpMsgPage (
        `MessageID` BIGINT UNSIGNED NOT NULL PRIMARY KEY
    ) ENGINE=MEMORY;

    INSERT INTO tmpMsgPage (`MessageID`)
        SELECT m.`MessageID`
        FROM `Messages` m
        WHERE m.`ConversationID` = _ConversationID
          AND m.`MessageID` > mycleared
          AND (IFNULL(_BeforeID, 0) = 0 OR m.`MessageID` < _BeforeID)
          AND NOT EXISTS (SELECT 1 FROM `MessageHidden` mh
                           WHERE mh.`MessageID` = m.`MessageID` AND mh.`UserID` = _UserID)
        ORDER BY m.`MessageID` DESC
        LIMIT 50;

    SELECT 'messages' AS _set,
        m.`MessageID`, m.`ConversationID`, m.`FromUserID`, m.`Kind`,
        IF(m.`IsDeleted` = 1, '', m.`Body`) AS `Body`, m.`SentAt`, m.`IsDeleted`, m.`DeletedAt`,
        m.`ReplyToMessageID`,
        r.`FromUserID` AS `ReplyFromUserID`, r.`Kind` AS `ReplyKind`,
        IF(IFNULL(r.`IsDeleted`, 0) = 1, '', LEFT(r.`Body`, 200)) AS `ReplyBody`,
        IFNULL(r.`IsDeleted`, 0) AS `ReplyIsDeleted`
    FROM tmpMsgPage p
    INNER JOIN `Messages` m ON m.`MessageID` = p.`MessageID`
    -- A quote of something from before the reader's history starts (a group they
    -- joined later, a chat they deleted) shows as "not available", never its text.
    LEFT JOIN `Messages` r ON r.`MessageID` = m.`ReplyToMessageID` AND r.`ConversationID` = m.`ConversationID`
        AND r.`MessageID` > mycleared
    ORDER BY m.`MessageID` DESC;

    SELECT 'photos' AS _set, mp.`PhotoID`, mp.`MessageID`, mp.`SortOrder`
    FROM tmpMsgPage p
    INNER JOIN `MessagePhotos` mp ON mp.`MessageID` = p.`MessageID`
    ORDER BY mp.`MessageID`, mp.`SortOrder`, mp.`PhotoID`;

    SELECT 'polls' AS _set, pl.`PollID`, pl.`MessageID`, pl.`IsMultiple`,
        DATE_FORMAT(pl.`CloseAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CloseAt`,
        DATE_FORMAT(pl.`ClosedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`,
        IF(pl.`ClosedAt` IS NULL AND (pl.`CloseAt` IS NULL OR pl.`CloseAt` > UTC_TIMESTAMP()), 1, 0) AS `IsOpen`
    FROM tmpMsgPage p
    INNER JOIN `MessagePolls` pl ON pl.`MessageID` = p.`MessageID`;

    SELECT 'pollOptions' AS _set, po.`OptionID`, po.`PollID`, po.`SortOrder`, po.`Text`
    FROM tmpMsgPage p
    INNER JOIN `MessagePolls` pl ON pl.`MessageID` = p.`MessageID`
    INNER JOIN `MessagePollOptions` po ON po.`PollID` = pl.`PollID`
    ORDER BY po.`PollID`, po.`SortOrder`, po.`OptionID`;

    SELECT 'pollVotes' AS _set, pv.`PollID`, pv.`OptionID`, pv.`UserID`
    FROM tmpMsgPage p
    INNER JOIN `MessagePolls` pl ON pl.`MessageID` = p.`MessageID`
    INNER JOIN `MessagePollVotes` pv ON pv.`PollID` = pl.`PollID`
    ORDER BY pv.`PollID`, pv.`VotedAt`, pv.`UserID`;

    SELECT 'reminders' AS _set, mr.`ReminderID`, mr.`MessageID`,
        DATE_FORMAT(mr.`RemindAt`, '%Y-%m-%dT%H:%i:%sZ') AS `RemindAt`,
        mr.`ForAll`, mr.`Status`,
        DATE_FORMAT(mr.`SentAt`, '%Y-%m-%dT%H:%i:%sZ') AS `SentAt`,
        DATE_FORMAT(mr.`CancelledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CancelledAt`
    FROM tmpMsgPage p
    INNER JOIN `MessageReminders` mr ON mr.`MessageID` = p.`MessageID`;

    SELECT 'reminderRecipients' AS _set, rr.`ReminderID`, rr.`UserID`
    FROM tmpMsgPage p
    INNER JOIN `MessageReminders` mr ON mr.`MessageID` = p.`MessageID`
    INNER JOIN `MessageReminderRecipients` rr ON rr.`ReminderID` = mr.`ReminderID`
    ORDER BY rr.`ReminderID`, rr.`UserID`;

    SELECT 'reads' AS _set, cm.`UserID`, cm.`LastReadMessageID`
    FROM `ConversationMembers` cm
    WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` <> _UserID;

    DROP TEMPORARY TABLE IF EXISTS tmpMsgPage;

    -- Reading the newest page marks the thread read. Reading an OLDER page must
    -- not: scrolling back through history would otherwise mark everything read
    -- and lose the reader's place.
    IF IFNULL(_BeforeID, 0) = 0 THEN
        SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mynewest
            FROM `Messages` m
            WHERE m.`ConversationID` = _ConversationID;

        IF mynewest > myoldread THEN
            UPDATE `ConversationMembers`
                SET `LastReadMessageID` = mynewest
                WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;

            -- For the ✓✓ on the other phones (socket 'message:read').
            SELECT 'read' AS _set, _ConversationID AS `ConversationID`, mykind AS `Kind`,
                mynewest AS `LastReadMessageID`,
                (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
                   FROM `ConversationMembers` cm2
                   INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = myhouseid AND hm2.`UserID` = cm2.`UserID`
                  WHERE cm2.`ConversationID` = _ConversationID) AS `MemberIDs`;
        END IF;
    END IF;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
