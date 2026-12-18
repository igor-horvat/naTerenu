USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessagePollClose`;
DELIMITER $$
CREATE PROCEDURE `MessagePollClose`(
    IN _PollID INT UNSIGNED,
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. Close a poll now -- only who asked it (104224). Closing a closed poll
    -- changes nothing and answers the same. The votes stay. Set 'poll'.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE mymsgid   BIGINT UNSIGNED DEFAULT 0;
    DECLARE myconvid  INT UNSIGNED DEFAULT 0;
    DECLARE myfrom    INT UNSIGNED DEFAULT 0;
    DECLARE mydeleted TINYINT DEFAULT 0;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';

    SELECT pl.`MessageID`, m.`ConversationID`, m.`FromUserID`, m.`IsDeleted`
        INTO mymsgid, myconvid, myfrom, mydeleted
        FROM `MessagePolls` pl
        INNER JOIN `Messages` m ON m.`MessageID` = pl.`MessageID`
        WHERE pl.`PollID` = _PollID LIMIT 1;
    IF myconvid = 0 OR mydeleted = 1 THEN
        SET mycode = 104229;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ConversationAccessCheck`(myconvid, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myfrom <> _UserID THEN
        SET mycode = 104224;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `MessagePolls`
        SET `ClosedAt` = UTC_TIMESTAMP()
        WHERE `PollID` = _PollID AND `ClosedAt` IS NULL;

    SELECT 'poll' AS _set, _PollID AS `PollID`, mymsgid AS `MessageID`, myconvid AS `ConversationID`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
           INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = myhouseid AND hm2.`UserID` = cm2.`UserID`
          WHERE cm2.`ConversationID` = myconvid) AS `MemberIDs`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
