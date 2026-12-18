USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationGroupUpdate`;
DELIMITER $$
CREATE PROCEDURE `ConversationGroupUpdate`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Title          VARCHAR(80),
    IN _Emoji          VARCHAR(16)
)
MyProc:BEGIN
    -- DB 50. Rename a group, or change its emoji. A group only (104207: the family
    -- chat and a direct chat have no name of their own) and its admin only (104208).
    -- A new name is told in the chat as a system line ('renamed:<title>').
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycreator  INT UNSIGNED DEFAULT 0;
    DECLARE myoldtitle VARCHAR(80) DEFAULT '';
    DECLARE mytitle    VARCHAR(80) DEFAULT '';
    DECLARE mymsg      BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mykind <> 'group' THEN
        SET mycode = 104207;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT IFNULL(c.`CreatedByUserID`, 0), c.`Title` INTO mycreator, myoldtitle
        FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID;
    IF mycreator <> _UserID THEN
        SET mycode = 104208;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET mytitle = TRIM(IFNULL(_Title, ''));
    IF mytitle = '' THEN
        SET mycode = 104205;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    UPDATE `Conversations`
        SET `Title` = mytitle, `Emoji` = LEFT(TRIM(IFNULL(_Emoji, '')), 16)
        WHERE `ConversationID` = _ConversationID;
    IF BINARY mytitle <> BINARY myoldtitle THEN
        CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'system', CONCAT('renamed:', mytitle), NULL, mymsg);
    END IF;
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'conversation' AS _set,
        c.`ConversationID`, c.`HouseholdID`, c.`Kind`, c.`Title`, c.`Emoji`,
        IF(c.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
        -- The first 8 characters of the file name (a uuid): a replaced photo is a new URL.
        IFNULL(LEFT(SUBSTRING_INDEX(c.`PhotoS3Key`, '/', -1), 8), '') AS `PhotoVersion`, c.`CreatedByUserID`, c.`LastMessageAt`,
        IFNULL((SELECT GROUP_CONCAT(x.`UserID` ORDER BY x.`UserID`)
                  FROM `ConversationMembers` x
                  INNER JOIN `HouseholdMembers` xh ON xh.`HouseholdID` = c.`HouseholdID` AND xh.`UserID` = x.`UserID`
                 WHERE x.`ConversationID` = c.`ConversationID`), '') AS `MemberIDs`
    FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
