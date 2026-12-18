USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessagePollClose`;
DELIMITER $$
CREATE PROCEDURE `MessagePollClose`(
    IN _PollID INT UNSIGNED,
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- CLOSE A POLL NOW (weAndMe's MessagePollClose; task 18): only who asked it (117821); closing a closed poll answers the
    -- same. The votes stay. Set 'poll'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE myconv, myclub, myfrom INT UNSIGNED DEFAULT 0;
    DECLARE mydeleted, myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT pl.`MessageID`, m.`ConversationID`, IFNULL(m.`FromUserID`, 0), m.`IsDeleted` INTO mymsg, myconv, myfrom, mydeleted
        FROM `MessagePolls` pl INNER JOIN `Messages` m ON m.`MessageID` = pl.`MessageID`
        WHERE pl.`PollID` = _PollID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 OR mydeleted = 1 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myfrom <> _UserID THEN
        SELECT 117821 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MessagePolls` SET `ClosedAt` = UTC_TIMESTAMP() WHERE `PollID` = _PollID AND `ClosedAt` IS NULL;
    SELECT 'poll' AS _set, _PollID AS `PollID`, mymsg AS `MessageID`, myconv AS `ConversationID`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = myconv AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
