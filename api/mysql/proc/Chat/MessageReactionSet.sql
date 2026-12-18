USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessageReactionSet`;
DELIMITER $$
CREATE PROCEDURE `MessageReactionSet`(
    IN _MessageID BIGINT UNSIGNED,
    IN _UserID    INT UNSIGNED,
    IN _Emoji     VARCHAR(16)     -- one of chatRules.ts REACTIONS (the DTO checks); '' = take mine back
)
MyProc:BEGIN
    -- A REACTION (thumbs up, heart, laughing face; task 18; weAndMe had it as "later"): one per person per message, another emoji replaces it, '' takes it
    -- back. A message the caller can see (history, not hidden, not deleted, not a system line: 117816 / 117815), with the
    -- right to write. Set 'reaction' (who to tell).
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myconv, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind, mymkind VARCHAR(10) DEFAULT '';
    DECLARE myminors, mydeleted TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycleared BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT m.`ConversationID`, m.`Kind`, m.`IsDeleted` INTO myconv, mymkind, mydeleted FROM `Messages` m WHERE m.`MessageID` = _MessageID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`ClearedUpToID` INTO mycleared FROM `ConversationMembers` cm WHERE cm.`ConversationID` = myconv AND cm.`UserID` = _UserID LIMIT 1;
    IF _MessageID <= IFNULL(mycleared, 0) OR mydeleted = 1
       OR EXISTS (SELECT 1 FROM `MessageHidden` h WHERE h.`MessageID` = _MessageID AND h.`UserID` = _UserID) THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymkind = 'system' THEN
        SELECT 117815 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Emoji, '') = '' THEN
        DELETE FROM `MessageReactions` WHERE `MessageID` = _MessageID AND `UserID` = _UserID;
    ELSE
        INSERT INTO `MessageReactions` (`MessageID`, `UserID`, `Emoji`) VALUES (_MessageID, _UserID, _Emoji)
            ON DUPLICATE KEY UPDATE `Emoji` = _Emoji, `ReactedAt` = NOW();
    END IF;
    SELECT 'reaction' AS _set, _MessageID AS `MessageID`, myconv AS `ConversationID`, IFNULL(_Emoji, '') AS `Emoji`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = myconv AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
