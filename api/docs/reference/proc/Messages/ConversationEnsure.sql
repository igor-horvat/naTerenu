USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationEnsure`;
DELIMITER $$
CREATE PROCEDURE `ConversationEnsure`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    -- 0 or NULL asks for the household's family chat; a member id asks for the
    -- one-to-one with that person.
    IN _OtherUserID INT UNSIGNED
)
MyProc:BEGIN
    -- Find the conversation, or create it. Idempotent: opening a thread twice
    -- gives the same one, which is what makes "message Ana" a safe thing for the
    -- client to call every time the screen opens -- and what makes "New chat" with
    -- somebody you already talk to open that chat instead of a second one.
    --
    -- DB 50: the household's chat is Kind 'family' (it was 'group'); GET /messages
    -- calls this with 0 first, so the family chat is always on the list. Opening a
    -- direct chat you deleted from your list brings it back, empty (ClearedUpToID).
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myrole     INT DEFAULT -1;
    DECLARE myotherrole INT DEFAULT -1;
    DECLARE myid       INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h
            ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
        LIMIT 1;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_OtherUserID, 0) = _UserID THEN
        SET mycode = 104209;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_OtherUserID, 0) = 0 THEN
        SELECT c.`ConversationID` INTO myid
            FROM `Conversations` c
            WHERE c.`HouseholdID` = _HouseholdID AND c.`Kind` = 'family' LIMIT 1;
    ELSE
        -- The other person must be in the same household. This is the whole of
        -- the abuse surface for messaging: no discovery, no strangers, only
        -- people already in a family with you.
        SELECT hm2.`Role` INTO myotherrole
            FROM `HouseholdMembers` hm2
            WHERE hm2.`HouseholdID` = _HouseholdID AND hm2.`UserID` = _OtherUserID
            LIMIT 1;
        IF myotherrole < 0 THEN
            SET mycode = 104204;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;

        -- The existing direct thread is the one whose membership is EXACTLY these
        -- two people -- matching on "contains both" would return a group thread
        -- that happens to include them.
        SELECT c.`ConversationID` INTO myid
            FROM `Conversations` c
            WHERE c.`HouseholdID` = _HouseholdID
              AND c.`Kind` = 'direct'
              AND (SELECT COUNT(*) FROM `ConversationMembers` cm
                    WHERE cm.`ConversationID` = c.`ConversationID`) = 2
              AND EXISTS (SELECT 1 FROM `ConversationMembers` a
                           WHERE a.`ConversationID` = c.`ConversationID` AND a.`UserID` = _UserID)
              AND EXISTS (SELECT 1 FROM `ConversationMembers` b
                           WHERE b.`ConversationID` = c.`ConversationID` AND b.`UserID` = _OtherUserID)
            LIMIT 1;
    END IF;

    IF myid = 0 THEN
        START TRANSACTION;

        INSERT INTO `Conversations` (`HouseholdID`, `Kind`)
        VALUES (_HouseholdID, IF(IFNULL(_OtherUserID, 0) = 0, 'family', 'direct'));
        SET myid = LAST_INSERT_ID();

        IF IFNULL(_OtherUserID, 0) = 0 THEN
            -- The family chat holds everyone in the household. Somebody who
            -- joins later is added when they first open it -- there is no
            -- backfill.
            INSERT IGNORE INTO `ConversationMembers` (`ConversationID`, `UserID`)
                SELECT myid, hm.`UserID` FROM `HouseholdMembers` hm
                WHERE hm.`HouseholdID` = _HouseholdID;
        ELSE
            INSERT IGNORE INTO `ConversationMembers` (`ConversationID`, `UserID`)
            VALUES (myid, _UserID), (myid, _OtherUserID);
        END IF;

        IF myrollback = 1 THEN
            ROLLBACK;
            SET mycode = 104210;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        ELSE
            COMMIT;
        END IF;
    ELSE
        -- An existing family chat may predate a new member.
        IF IFNULL(_OtherUserID, 0) = 0 THEN
            INSERT IGNORE INTO `ConversationMembers` (`ConversationID`, `UserID`)
            VALUES (myid, _UserID);
        END IF;
        -- Asked for again: back on the caller's list if they had deleted it.
        UPDATE `ConversationMembers` SET `HiddenAt` = NULL
            WHERE `ConversationID` = myid AND `UserID` = _UserID AND `HiddenAt` IS NOT NULL;
    END IF;

    SELECT c.`ConversationID`, c.`HouseholdID`, c.`Kind`, c.`Title`, c.`Emoji`,
           IF(c.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
           -- The first 8 characters of the file name (a uuid): a replaced photo is a new URL.
           IFNULL(LEFT(SUBSTRING_INDEX(c.`PhotoS3Key`, '/', -1), 8), '') AS `PhotoVersion`, c.`CreatedByUserID`, c.`LastMessageAt`,
           IFNULL((SELECT GROUP_CONCAT(x.`UserID` ORDER BY x.`UserID`)
                     FROM `ConversationMembers` x
                     INNER JOIN `HouseholdMembers` xh
                         ON xh.`HouseholdID` = c.`HouseholdID` AND xh.`UserID` = x.`UserID`
                    WHERE x.`ConversationID` = c.`ConversationID`), '') AS `MemberIDs`
        FROM `Conversations` c WHERE c.`ConversationID` = myid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
