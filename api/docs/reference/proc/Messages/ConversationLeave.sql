USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationLeave`;
DELIMITER $$
CREATE PROCEDURE `ConversationLeave`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. Leave a group. Anyone may; never the family chat (104211, it holds the
    -- whole household by definition) and not a direct chat (104212 -- that one is
    -- deleted from the list, ConversationHide).
    --
    -- The admin leaving hands the group to the longest-standing member still in the
    -- family (JoinedAt, then UserID). The last one out deletes the group with
    -- everything in it: set 'files' carries the S3 keys (its photos, the group
    -- picture) for the API to delete after the commit, and its queued reminders are
    -- cancelled first.
    --
    -- Set 'left': Deleted 1/0, MemberIDs (who is still in -- told over the socket),
    -- CreatedByUserID (the admin now).
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycreator  INT UNSIGNED DEFAULT 0;
    DECLARE myleft     INT DEFAULT 0;
    DECLARE mydeleted  TINYINT DEFAULT 0;
    DECLARE mymsg      BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mykind = 'family' THEN
        SET mycode = 104211;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mykind <> 'group' THEN
        SET mycode = 104212;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT IFNULL(c.`CreatedByUserID`, 0) INTO mycreator
        FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID;

    DROP TEMPORARY TABLE IF EXISTS tmpLeaveFiles;
    CREATE TEMPORARY TABLE tmpLeaveFiles (`S3Key` VARCHAR(255) NOT NULL);

    START TRANSACTION;

    DELETE FROM `ConversationMembers`
        WHERE `ConversationID` = _ConversationID AND `UserID` = _UserID;

    SELECT COUNT(*) INTO myleft
        FROM `ConversationMembers` cm
        INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = myhouseid AND hm.`UserID` = cm.`UserID`
        WHERE cm.`ConversationID` = _ConversationID;

    IF myleft = 0 THEN
        INSERT INTO tmpLeaveFiles (`S3Key`)
            SELECT mp.`S3Key` FROM `MessagePhotos` mp WHERE mp.`ConversationID` = _ConversationID;
        INSERT INTO tmpLeaveFiles (`S3Key`)
            SELECT c.`PhotoS3Key` FROM `Conversations` c
            WHERE c.`ConversationID` = _ConversationID AND c.`PhotoS3Key` IS NOT NULL;
        UPDATE `ReminderQueue` q
            INNER JOIN `MessageReminders` mr ON mr.`ReminderID` = q.`RefID`
            INNER JOIN `Messages` m ON m.`MessageID` = mr.`MessageID`
            SET q.`Status` = 4, q.`ClaimToken` = NULL
            WHERE q.`Kind` = 'message' AND q.`Status` IN (0, 1) AND m.`ConversationID` = _ConversationID;
        -- Messages, members, photos, polls and reminders cascade.
        DELETE FROM `Conversations` WHERE `ConversationID` = _ConversationID;
        SET mydeleted = 1;
    ELSE
        IF mycreator = _UserID THEN
            UPDATE `Conversations` c
                SET c.`CreatedByUserID` = (
                    SELECT cm.`UserID` FROM `ConversationMembers` cm
                    INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = myhouseid AND hm.`UserID` = cm.`UserID`
                    WHERE cm.`ConversationID` = _ConversationID
                    ORDER BY cm.`JoinedAt`, cm.`UserID` LIMIT 1)
                WHERE c.`ConversationID` = _ConversationID;
        END IF;
        CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'system', 'left', NULL, mymsg);
    END IF;

    IF myrollback = 1 THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS tmpLeaveFiles;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'left' AS _set, _ConversationID AS `ConversationID`, mydeleted AS `Deleted`,
        IFNULL((SELECT GROUP_CONCAT(x.`UserID` ORDER BY x.`UserID`)
                  FROM `ConversationMembers` x
                  INNER JOIN `HouseholdMembers` xh ON xh.`HouseholdID` = myhouseid AND xh.`UserID` = x.`UserID`
                 WHERE x.`ConversationID` = _ConversationID), '') AS `MemberIDs`,
        (SELECT c.`CreatedByUserID` FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID) AS `CreatedByUserID`;

    SELECT 'files' AS _set, f.`S3Key` FROM tmpLeaveFiles f;
    DROP TEMPORARY TABLE IF EXISTS tmpLeaveFiles;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
