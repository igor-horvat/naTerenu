USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationReadMark`;
DELIMITER $$
CREATE PROCEDURE `ConversationReadMark`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _MessageID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. "I have seen up to here" from a thread that is open while messages
    -- arrive over the socket -- MessagesGet moves the marker only when a page is
    -- loaded. Only ever forward, and never past the newest message there is.
    -- Set 'read' (the same shape MessagesGet gives): the new marker and who to tell,
    -- for the ✓✓ in a direct chat; Changed 0 = nothing to tell.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';
    DECLARE myold     BIGINT UNSIGNED DEFAULT 0;
    DECLARE mynew     BIGINT UNSIGNED DEFAULT 0;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT cm.`LastReadMessageID` INTO myold
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID;

    SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mynew
        FROM `Messages` m
        WHERE m.`ConversationID` = _ConversationID AND m.`MessageID` <= IFNULL(_MessageID, 0);

    IF mynew > myold THEN
        UPDATE `ConversationMembers`
            SET `LastReadMessageID` = mynew
            WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
    END IF;

    SELECT 'read' AS _set, _ConversationID AS `ConversationID`, mykind AS `Kind`,
        GREATEST(myold, mynew) AS `LastReadMessageID`, IF(mynew > myold, 1, 0) AS `Changed`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
           INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = myhouseid AND hm2.`UserID` = cm2.`UserID`
          WHERE cm2.`ConversationID` = _ConversationID) AS `MemberIDs`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
