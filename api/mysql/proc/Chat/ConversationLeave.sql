USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationLeave`;
DELIMITER $$
CREATE PROCEDURE `ConversationLeave`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- LEAVE A CONVERSATION PEOPLE MADE (custom, player; task 18). A system conversation follows the roster and is never
    -- left, a direct chat is hidden instead (117827). RULE 2: A MINOR'S GUARDIAN WHO IS THERE BECAUSE OF THE CHILD CANNOT
    -- LEAVE (117826) -- they can mute it. The system line 'left'; then ChatRosterSync (rule 1: a minor left without a
    -- guardian goes too). Set 'left' { ConversationID, MemberIDs }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysource VARCHAR(10) DEFAULT '';
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConversationLeave: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind NOT IN ('custom', 'player') THEN
        SELECT 117827 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`Source` INTO mysource FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID AND cm.`LeftAt` IS NULL LIMIT 1;
    IF mysource = 'auto' THEN
        SELECT 117826 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `ConversationMembers` SET `LeftAt` = NOW(), `LeftReason` = 'left' WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`) VALUES (_ConversationID, myclub, _UserID, 'removed', 'left');
    CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'system', 'left', NULL, mymsg);
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'left' AS _set, _ConversationID AS `ConversationID`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = _ConversationID AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
