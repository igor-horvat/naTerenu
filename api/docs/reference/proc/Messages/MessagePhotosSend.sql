USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessagePhotosSend`;
DELIMITER $$
CREATE PROCEDURE `MessagePhotosSend`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Caption        VARCHAR(4000),
    -- A JSON array of the private keys the API has just stored, in the order picked.
    IN _Keys           TEXT,
    IN _ReplyToID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. One 'photos' message: 1 to 10 pictures (104214) and an optional caption
    -- (the message's Body). ONE message of the monthly quota however many pictures
    -- it carries -- a send is a send. The files are already in S3 when this runs; on
    -- any refusal the API deletes them again.
    --
    -- Set 'message' (MessageSend's shape).
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycount    INT DEFAULT 0;
    DECLARE myenabled  TINYINT DEFAULT 0;
    DECLARE myallowed  TINYINT DEFAULT 0;
    DECLARE mynewid    BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _Keys IS NULL OR JSON_VALID(_Keys) = 0 THEN
        SET mycode = 104214;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mycount
        FROM JSON_TABLE(_Keys, '$[*]' COLUMNS (`k` VARCHAR(255) PATH '$')) j
        WHERE IFNULL(j.`k`, '') <> '';
    IF mycount < 1 OR mycount > 10 THEN
        SET mycode = 104214;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, myhouseid, 'messages', myenabled, myallowed);
    IF myallowed = 0 THEN
        SET mycode = 103302;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myhouseid, _UserID, 'photos', TRIM(IFNULL(_Caption, '')), _ReplyToID, mynewid);
    INSERT INTO `MessagePhotos` (`MessageID`, `ConversationID`, `S3Key`, `SortOrder`)
        SELECT mynewid, _ConversationID, j.`k`, j.`n` - 1
        FROM JSON_TABLE(_Keys, '$[*]' COLUMNS (`n` FOR ORDINALITY, `k` VARCHAR(255) PATH '$')) j
        WHERE IFNULL(j.`k`, '') <> '';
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
