USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationReadMark`;
DELIMITER $$
CREATE PROCEDURE `ConversationReadMark`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _MessageID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- "SEEN UP TO HERE" from an open thread (weAndMe's ConversationReadMark; task 18): only ever forward, never past the
    -- newest message. Set 'read' { ConversationID, Kind, LastReadMessageID, Changed, MemberIDs } (the ✓✓ of a direct chat).
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE myold, mynew BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`LastReadMessageID` INTO myold FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mynew FROM `Messages` m
        WHERE m.`ConversationID` = _ConversationID AND m.`MessageID` <= IFNULL(_MessageID, 0);
    IF mynew > IFNULL(myold, 0) THEN
        UPDATE `ConversationMembers` SET `LastReadMessageID` = mynew WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
    END IF;
    SELECT 'read' AS _set, _ConversationID AS `ConversationID`, mykind AS `Kind`, GREATEST(IFNULL(myold, 0), mynew) AS `LastReadMessageID`,
        IF(mynew > IFNULL(myold, 0), 1, 0) AS `Changed`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = _ConversationID AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
