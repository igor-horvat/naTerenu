USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessagePollCreate`;
DELIMITER $$
CREATE PROCEDURE `MessagePollCreate`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Question       VARCHAR(300),
    -- A JSON array of 2 to 10 option texts, in order.
    IN _Options        TEXT,
    IN _IsMultiple     TINYINT,
    -- UTC; NULL = open until its maker closes it.
    IN _CloseAt        DATETIME
)
MyProc:BEGIN
    -- DB 50. A 'poll' message: the question is its Body, 2 to 10 different options
    -- (104219; "Pizza" and "pizza" are the same option), single or multiple choice,
    -- an optional closing time in the future (104220). One message of the quota.
    -- Set 'message' (MessageSend's shape).
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycount    INT DEFAULT 0;
    DECLARE mydistinct INT DEFAULT 0;
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mynewid    BIGINT UNSIGNED DEFAULT 0;
    DECLARE mypollid   INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(TRIM(_Question), '') = '' THEN
        SET mycode = 104203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _Options IS NULL OR JSON_VALID(_Options) = 0 THEN
        SET mycode = 104219;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpPollOptions;
    CREATE TEMPORARY TABLE tmpPollOptions (
        `n` INT UNSIGNED NOT NULL PRIMARY KEY,
        `t` VARCHAR(100) COLLATE utf8mb4_unicode_ci NOT NULL
    );
    INSERT INTO tmpPollOptions (`n`, `t`)
        SELECT j.`n`, LEFT(TRIM(j.`t`), 100)
        FROM JSON_TABLE(_Options, '$[*]' COLUMNS (`n` FOR ORDINALITY, `t` VARCHAR(400) PATH '$')) j
        WHERE TRIM(IFNULL(j.`t`, '')) <> '';
    SELECT COUNT(*), COUNT(DISTINCT `t`) INTO mycount, mydistinct FROM tmpPollOptions;
    IF mycount < 2 OR mycount > 10 OR mydistinct <> mycount THEN
        DROP TEMPORARY TABLE IF EXISTS tmpPollOptions;
        SET mycode = 104219;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _CloseAt IS NOT NULL AND _CloseAt <= UTC_TIMESTAMP() THEN
        DROP TEMPORARY TABLE IF EXISTS tmpPollOptions;
        SET mycode = 104220;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'messages', myenabled, myallowed);
    IF myallowed = 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpPollOptions;
        SET mycode = 103302;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'poll', TRIM(_Question), NULL, mynewid);
    INSERT INTO `MessagePolls` (`MessageID`, `IsMultiple`, `CloseAt`)
        VALUES (mynewid, IF(IFNULL(_IsMultiple, 0) = 1, 1, 0), _CloseAt);
    SET mypollid = LAST_INSERT_ID();
    INSERT INTO `MessagePollOptions` (`PollID`, `SortOrder`, `Text`)
        SELECT mypollid, o.`n` - 1, o.`t` FROM tmpPollOptions o ORDER BY o.`n`;
    DROP TEMPORARY TABLE IF EXISTS tmpPollOptions;
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'message' AS _set,
        m.`MessageID`, m.`ConversationID`, m.`HouseholdID`, m.`FromUserID`, m.`Kind`,
        m.`Body`, m.`ReplyToMessageID`, m.`SentAt`,
        (SELECT GROUP_CONCAT(cm.`UserID` ORDER BY cm.`UserID`)
           FROM `ConversationMembers` cm
           INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = m.`HouseholdID` AND hm.`UserID` = cm.`UserID`
          WHERE cm.`ConversationID` = m.`ConversationID`) AS `MemberIDs`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = m.`ConversationID` AND cm2.`IsMuted` = 1) AS `MutedIDs`
        FROM `Messages` m WHERE m.`MessageID` = mynewid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
