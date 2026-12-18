USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationRename`;
DELIMITER $$
CREATE PROCEDURE `ConversationRename`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Title          VARCHAR(80)
)
MyProc:BEGIN
    -- RENAME A CONVERSATION STAFF MADE (custom only: 117827; task 18): any staff member of it (117828), 2..80 characters
    -- (117824). A group's conversation is named by the group. The system line renamed:<title>. Set 'conversation'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystanding VARCHAR(10) DEFAULT '';
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConversationRename: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind <> 'custom' THEN
        SELECT 117827 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`Standing` INTO mystanding FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID AND cm.`LeftAt` IS NULL LIMIT 1;
    IF mystanding <> 'staff' THEN
        SELECT 117828 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Title, ''))) < 2 THEN
        SELECT 117824 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `Conversations` SET `Title` = LEFT(TRIM(_Title), 80) WHERE `ConversationID` = _ConversationID;
    CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'system', LEFT(CONCAT('renamed:', TRIM(_Title)), 100), NULL, mymsg);
    COMMIT;
    SELECT 'conversation' AS _set, _ConversationID AS `ConversationID`, LEFT(TRIM(_Title), 80) AS `Title`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = _ConversationID AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
