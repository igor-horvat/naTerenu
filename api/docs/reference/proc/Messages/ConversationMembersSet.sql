USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationMembersSet`;
DELIMITER $$
CREATE PROCEDURE `ConversationMembersSet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    -- JSON arrays of UserIDs; NULL or '[]' = nobody.
    IN _AddIDs         VARCHAR(2000),
    IN _RemoveIDs      VARCHAR(2000)
)
MyProc:BEGIN
    -- DB 50. The group's admin adds and removes members: a group only (104207), the
    -- admin only (104208), only members of the household can be added (104204). The
    -- admin removes nobody with this, themself included -- leaving is
    -- ConversationLeave.
    --
    -- Somebody added starts AFTER what was said before them (ClearedUpToID = the
    -- newest message at that moment), the WhatsApp rule: adding grandma to the kids'
    -- group does not show her the history. Somebody removed loses the group whole --
    -- it is gone from their list and nothing in it opens for them any more.
    --
    -- Both are told in the chat as system lines ('removed:<ids>', 'added:<ids>').
    -- Set 'conversation' (MemberIDs = after), set 'change' (AddedIDs, RemovedIDs --
    -- the removed are told over the socket too, so their list drops the group).
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycreator  INT UNSIGNED DEFAULT 0;
    DECLARE mybad      INT DEFAULT 0;
    DECLARE myaddcsv   VARCHAR(2000) DEFAULT NULL;
    DECLARE myremcsv   VARCHAR(2000) DEFAULT NULL;
    DECLARE mylast     BIGINT UNSIGNED DEFAULT 0;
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

    SELECT IFNULL(c.`CreatedByUserID`, 0) INTO mycreator
        FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID;
    IF mycreator <> _UserID THEN
        SET mycode = 104208;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF (_AddIDs IS NOT NULL AND JSON_VALID(_AddIDs) = 0)
       OR (_RemoveIDs IS NOT NULL AND JSON_VALID(_RemoveIDs) = 0) THEN
        SET mycode = 104232;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;
    DROP TEMPORARY TABLE IF EXISTS tmpGroupRemove;
    CREATE TEMPORARY TABLE tmpGroupAdd (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    CREATE TEMPORARY TABLE tmpGroupRemove (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;

    IF _AddIDs IS NOT NULL THEN
        INSERT IGNORE INTO tmpGroupAdd (`UserID`)
            SELECT j.`uid` FROM JSON_TABLE(_AddIDs, '$[*]' COLUMNS (`uid` INT UNSIGNED PATH '$')) j
            WHERE j.`uid` IS NOT NULL AND j.`uid` > 0 AND j.`uid` <> _UserID;
    END IF;
    IF _RemoveIDs IS NOT NULL THEN
        INSERT IGNORE INTO tmpGroupRemove (`UserID`)
            SELECT j.`uid` FROM JSON_TABLE(_RemoveIDs, '$[*]' COLUMNS (`uid` INT UNSIGNED PATH '$')) j
            WHERE j.`uid` IS NOT NULL AND j.`uid` > 0 AND j.`uid` <> _UserID;
    END IF;

    SELECT COUNT(*) INTO mybad
        FROM tmpGroupAdd t
        LEFT JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = myhouseid AND hm.`UserID` = t.`UserID`
        WHERE hm.`UserID` IS NULL;
    IF mybad > 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;
        DROP TEMPORARY TABLE IF EXISTS tmpGroupRemove;
        SET mycode = 104204;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Only real changes: an add of somebody already in, a removal of somebody not.
    DELETE t FROM tmpGroupAdd t
        INNER JOIN `ConversationMembers` cm
            ON cm.`ConversationID` = _ConversationID AND cm.`UserID` = t.`UserID`;
    DELETE t FROM tmpGroupRemove t
        LEFT JOIN `ConversationMembers` cm
            ON cm.`ConversationID` = _ConversationID AND cm.`UserID` = t.`UserID`
        WHERE cm.`UserID` IS NULL;

    SELECT GROUP_CONCAT(`UserID` ORDER BY `UserID`) INTO myaddcsv FROM tmpGroupAdd;
    SELECT GROUP_CONCAT(`UserID` ORDER BY `UserID`) INTO myremcsv FROM tmpGroupRemove;

    START TRANSACTION;

    IF myremcsv IS NOT NULL THEN
        DELETE cm FROM `ConversationMembers` cm
            INNER JOIN tmpGroupRemove t ON t.`UserID` = cm.`UserID`
            WHERE cm.`ConversationID` = _ConversationID;
        CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'system', CONCAT('removed:', myremcsv), NULL, mymsg);
    END IF;

    IF myaddcsv IS NOT NULL THEN
        SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mylast
            FROM `Messages` m WHERE m.`ConversationID` = _ConversationID;
        INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `LastReadMessageID`, `ClearedUpToID`)
            SELECT _ConversationID, t.`UserID`, mylast, mylast FROM tmpGroupAdd t;
        CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'system', CONCAT('added:', myaddcsv), NULL, mymsg);
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;
    DROP TEMPORARY TABLE IF EXISTS tmpGroupRemove;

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

    SELECT 'change' AS _set, IFNULL(myaddcsv, '') AS `AddedIDs`, IFNULL(myremcsv, '') AS `RemovedIDs`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
