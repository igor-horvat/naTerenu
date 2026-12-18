USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessagesGet`;
DELIMITER $$
CREATE PROCEDURE `MessagesGet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _BeforeID       BIGINT UNSIGNED,   -- 0 = from the newest; paging by id, never by offset
    IN _Limit          INT
)
MyProc:BEGIN
    -- ONE CONVERSATION'S MESSAGES, newest first (weAndMe's MessagesGet; task 18), and the read marker moved up when the
    -- newest page is read. Only through ConversationAccessCheck (rule 9: nobody reads a conversation they are not in).
    -- What the caller may see: after their ClearedUpToID, without what they deleted for themselves; a message deleted for
    -- everyone stays in its place with NO body (its copy, if any, is the safeguarding contact's). Bodies, quotes and poll
    -- options are CIPHERTEXT: the API decrypts them. Sets: messages, photos, polls, pollOptions, pollVotes, reactions,
    -- reads (how far each other member has read: the ✓✓), read (when this read moved the caller's marker).
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycleared, myoldread, mynewest BIGINT UNSIGNED DEFAULT 0;
    DECLARE mylimit INT DEFAULT 50;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mylimit = LEAST(GREATEST(IFNULL(_Limit, 50), 1), 100);
    SELECT cm.`ClearedUpToID`, cm.`LastReadMessageID` INTO mycleared, myoldread
        FROM `ConversationMembers` cm WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID LIMIT 1;

    DROP TEMPORARY TABLE IF EXISTS tmpMsgPage;
    CREATE TEMPORARY TABLE tmpMsgPage (`MessageID` BIGINT UNSIGNED NOT NULL PRIMARY KEY, `Shown` TINYINT UNSIGNED NOT NULL) ENGINE=MEMORY;
    INSERT INTO tmpMsgPage (`MessageID`, `Shown`)
        SELECT m.`MessageID`, IF(m.`IsDeleted` = 1, 0, 1)
        FROM `Messages` m
        WHERE m.`ConversationID` = _ConversationID
          AND m.`MessageID` > mycleared
          AND (IFNULL(_BeforeID, 0) = 0 OR m.`MessageID` < _BeforeID)
          AND NOT EXISTS (SELECT 1 FROM `MessageHidden` mh WHERE mh.`MessageID` = m.`MessageID` AND mh.`UserID` = _UserID)
        ORDER BY m.`MessageID` DESC
        LIMIT mylimit;

    SELECT 'messages' AS _set,
        m.`MessageID`, m.`ConversationID`, m.`FromUserID`, m.`FromName`, m.`Kind`,
        IF(m.`IsDeleted` = 1, '', m.`Body`) AS `Body`, m.`SentAt`, m.`IsDeleted`, m.`DeletedAt`,
        m.`ReplyToMessageID`, r.`FromUserID` AS `ReplyFromUserID`, r.`FromName` AS `ReplyFromName`, r.`Kind` AS `ReplyKind`,
        IF(r.`MessageID` IS NULL OR r.`IsDeleted` = 1, '', r.`Body`) AS `ReplyBody`,
        IFNULL(r.`IsDeleted`, 0) AS `ReplyIsDeleted`, IF(r.`MessageID` IS NULL AND m.`ReplyToMessageID` IS NOT NULL, 1, 0) AS `ReplyGone`
    FROM tmpMsgPage p
    INNER JOIN `Messages` m ON m.`MessageID` = p.`MessageID`
    LEFT JOIN `Messages` r ON r.`MessageID` = m.`ReplyToMessageID` AND r.`ConversationID` = m.`ConversationID` AND r.`MessageID` > mycleared
    ORDER BY m.`MessageID` DESC;

    SELECT 'photos' AS _set, mp.`PhotoID`, mp.`MessageID`, mp.`SortOrder`
        FROM tmpMsgPage p INNER JOIN `MessagePhotos` mp ON mp.`MessageID` = p.`MessageID`
        WHERE p.`Shown` = 1
        ORDER BY mp.`MessageID`, mp.`SortOrder`, mp.`PhotoID`;
    SELECT 'polls' AS _set, pl.`PollID`, pl.`MessageID`, pl.`IsMultiple`,
        DATE_FORMAT(pl.`CloseAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CloseAt`,
        DATE_FORMAT(pl.`ClosedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`,
        IF(pl.`ClosedAt` IS NULL AND (pl.`CloseAt` IS NULL OR pl.`CloseAt` > UTC_TIMESTAMP()), 1, 0) AS `IsOpen`
        FROM tmpMsgPage p INNER JOIN `MessagePolls` pl ON pl.`MessageID` = p.`MessageID`
        WHERE p.`Shown` = 1;
    SELECT 'pollOptions' AS _set, po.`OptionID`, po.`PollID`, po.`SortOrder`, po.`Text`, m.`ConversationID`
        FROM tmpMsgPage p
        INNER JOIN `MessagePolls` pl ON pl.`MessageID` = p.`MessageID`
        INNER JOIN `MessagePollOptions` po ON po.`PollID` = pl.`PollID`
        INNER JOIN `Messages` m ON m.`MessageID` = pl.`MessageID`
        WHERE p.`Shown` = 1
        ORDER BY po.`PollID`, po.`SortOrder`, po.`OptionID`;
    SELECT 'pollVotes' AS _set, pv.`PollID`, pv.`OptionID`, pv.`UserID`
        FROM tmpMsgPage p
        INNER JOIN `MessagePolls` pl ON pl.`MessageID` = p.`MessageID`
        INNER JOIN `MessagePollVotes` pv ON pv.`PollID` = pl.`PollID`
        WHERE p.`Shown` = 1
        ORDER BY pv.`PollID`, pv.`VotedAt`, pv.`UserID`;
    SELECT 'reactions' AS _set, mr.`MessageID`, mr.`UserID`, mr.`Emoji`
        FROM tmpMsgPage p INNER JOIN `MessageReactions` mr ON mr.`MessageID` = p.`MessageID`
        WHERE p.`Shown` = 1
        ORDER BY mr.`MessageID`, mr.`ReactedAt`;
    SELECT 'reads' AS _set, cm.`UserID`, cm.`LastReadMessageID`
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` <> _UserID AND cm.`LeftAt` IS NULL;
    DROP TEMPORARY TABLE IF EXISTS tmpMsgPage;

    IF IFNULL(_BeforeID, 0) = 0 THEN
        SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mynewest FROM `Messages` m WHERE m.`ConversationID` = _ConversationID;
        IF mynewest > IFNULL(myoldread, 0) THEN
            UPDATE `ConversationMembers` SET `LastReadMessageID` = mynewest
                WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
            SELECT 'read' AS _set, _ConversationID AS `ConversationID`, mykind AS `Kind`, mynewest AS `LastReadMessageID`, 1 AS `Changed`,
                (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
                  WHERE cm2.`ConversationID` = _ConversationID AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
        END IF;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
