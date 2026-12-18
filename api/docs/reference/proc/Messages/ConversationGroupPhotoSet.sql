USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationGroupPhotoSet`;
DELIMITER $$
CREATE PROCEDURE `ConversationGroupPhotoSet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    -- The new private key (messages/<HouseholdID>/<uuid>.<ext>), written by the API
    -- after its upload; NULL or '' removes the photo (the emoji shows again).
    IN _S3Key          VARCHAR(255)
)
MyProc:BEGIN
    -- DB 50. A group's photo: a group only (104207), its admin only (104208). Set
    -- 'old' carries the key it replaced, which the API deletes after this commits;
    -- set 'conversation' is the group as it is now. A new photo is told in the chat
    -- ('photo'); removing it is not.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycreator  INT UNSIGNED DEFAULT 0;
    DECLARE myoldkey   VARCHAR(255) DEFAULT NULL;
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

    SELECT IFNULL(c.`CreatedByUserID`, 0), c.`PhotoS3Key` INTO mycreator, myoldkey
        FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID;
    IF mycreator <> _UserID THEN
        SET mycode = 104208;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    UPDATE `Conversations`
        SET `PhotoS3Key` = NULLIF(TRIM(IFNULL(_S3Key, '')), '')
        WHERE `ConversationID` = _ConversationID;
    IF IFNULL(_S3Key, '') <> '' THEN
        CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'system', 'photo', NULL, mymsg);
    END IF;
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'old' AS _set, myoldkey AS `OldKey`;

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
