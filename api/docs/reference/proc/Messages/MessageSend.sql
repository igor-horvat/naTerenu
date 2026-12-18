USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessageSend`;
DELIMITER $$
CREATE PROCEDURE `MessageSend`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Body           VARCHAR(4000),
    -- DB 50: the message this one answers; 0 / NULL = none.
    IN _ReplyToID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- THE METERED WRITE the plan matrix has been holding a slot for since v0.1.0.
    --
    -- The quota is counted PER CALENDAR MONTH from the Messages table in
    -- ModuleQuotaCheck rather than from UserLimits.MessagesSent. The counter column
    -- stays vestigial: a counter and the rows it counts are two truths, and they
    -- diverge the first time a message is deleted or a month rolls over while a
    -- request is in flight. DB 50: every kind of send (photos, poll, reminder) is one
    -- row and one message of the quota; the 'system' lines are not counted.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mynewid    BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    -- Being in the household is not being in the conversation: a direct message
    -- between two members must not be readable or writable by the other two just
    -- because they share a household. ConversationAccessCheck checks both.
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(TRIM(_Body), '') = '' THEN
        SET mycode = 104203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'messages', myenabled, myallowed);
    IF myallowed = 0 THEN
        SET mycode = 103302;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'text', _Body, _ReplyToID, mynewid);
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    -- MemberIDs comes back with the row so the API knows who to deliver to without a
    -- second round trip; MutedIDs are the members who get no push from this chat.
    SELECT 'message' AS _set,
        m.`MessageID`, m.`ConversationID`, m.`HouseholdID`, m.`FromUserID`, m.`Kind`,
        m.`Body`, m.`ReplyToMessageID`, m.`SentAt`,
        (SELECT GROUP_CONCAT(cm.`UserID` ORDER BY cm.`UserID`)
           FROM `ConversationMembers` cm
           INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = m.`HouseholdID` AND hm.`UserID` = cm.`UserID`
          WHERE cm.`ConversationID` = m.`ConversationID`) AS `MemberIDs`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = m.`ConversationID` AND cm2.`IsMuted` = 1) AS `MutedIDs`
        FROM `Messages` m WHERE m.`MessageID` = mynewid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
