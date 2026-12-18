USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessageDelete`;
DELIMITER $$
CREATE PROCEDURE `MessageDelete`(
    IN _MessageID   BIGINT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _ForEveryone TINYINT          -- 1 = for everyone, 0 = for me
)
MyProc:BEGIN
    -- LONG-PRESS › DELETE (weAndMe's MessageDelete; task 18).
    --   FOR ME: a MessageHidden row; nobody else's view changes.
    --   FOR EVERYONE: the sender's own message (117813), never a system line (117815), within 24 HOURS (117814). The row
    --   stays as "Poruka je obrisana" with no body.
    --   RULE 8: IN A CONVERSATION WITH MINORS (HasMinors) the ciphertext is first copied to MessageKept for 90 days
    --   (KeptUntil), for the club's safeguarding contact only (ClubChatKeptOpen: a logged request with a reason); the
    --   pictures and the poll stay, hidden, until ChatKeptPurge. WITHOUT MINORS the pictures go (set 'files', for the API to
    --   delete) -- unless a report keeps the message (RULE 7: MessageReports has its own copy and the pictures stay) -- and
    --   the poll goes. A message already deleted answers the same. Not refused in a read-only conversation (taking a
    --   message back is never blocked). Set 'deleted' { MessageID, ConversationID, ForEveryone, Kept, MemberIDs }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myconv, myclub, myfrom INT UNSIGNED DEFAULT 0;
    DECLARE mymkind, mykind VARCHAR(10) DEFAULT '';
    DECLARE myisdeleted, myminors, mykept, myreported TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysent DATETIME DEFAULT NULL;
    DECLARE mycleared BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MessageDelete: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT m.`ConversationID`, IFNULL(m.`FromUserID`, 0), m.`Kind`, m.`IsDeleted`, m.`SentAt`
        INTO myconv, myfrom, mymkind, myisdeleted, mysent
        FROM `Messages` m WHERE m.`MessageID` = _MessageID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`ClearedUpToID` INTO mycleared FROM `ConversationMembers` cm WHERE cm.`ConversationID` = myconv AND cm.`UserID` = _UserID LIMIT 1;
    IF _MessageID <= IFNULL(mycleared, 0) THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
    CREATE TEMPORARY TABLE tmpDeleteFiles (`S3Key` VARCHAR(255) NOT NULL);
    IF IFNULL(_ForEveryone, 0) = 1 THEN
        IF myfrom <> _UserID THEN
            DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
            SELECT 117813 AS exit_code; LEAVE MyProc;
        END IF;
        IF mymkind = 'system' THEN
            DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
            SELECT 117815 AS exit_code; LEAVE MyProc;
        END IF;
        IF myisdeleted = 0 THEN
            IF mysent < NOW() - INTERVAL 24 HOUR THEN
                DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
                SELECT 117814 AS exit_code; LEAVE MyProc;
            END IF;
            SET myreported = IF(EXISTS (SELECT 1 FROM `MessageReports` r WHERE r.`MessageID` = _MessageID), 1, 0);
            START TRANSACTION;
            IF myminors = 1 THEN
                -- rule 8: the 90-day copy, for the safeguarding contact
                INSERT INTO `MessageKept` (`MessageID`, `ClubID`, `ConversationID`, `Kind`, `BodyEnc`, `FromUserID`, `FromName`, `SentAt`, `DeletedAt`, `KeptUntil`)
                    SELECT m.`MessageID`, m.`ClubID`, m.`ConversationID`, m.`Kind`, m.`Body`, m.`FromUserID`, m.`FromName`, m.`SentAt`, NOW(), NOW() + INTERVAL 90 DAY
                    FROM `Messages` m WHERE m.`MessageID` = _MessageID
                      AND NOT EXISTS (SELECT 1 FROM `MessageKept` k WHERE k.`MessageID` = _MessageID);
                SET mykept = 1;
            ELSE
                IF myreported = 0 THEN
                    INSERT INTO tmpDeleteFiles (`S3Key`) SELECT mp.`S3Key` FROM `MessagePhotos` mp WHERE mp.`MessageID` = _MessageID;
                    DELETE FROM `MessagePhotos` WHERE `MessageID` = _MessageID;
                END IF;
                DELETE FROM `MessagePolls` WHERE `MessageID` = _MessageID;
            END IF;
            DELETE FROM `MessageReactions` WHERE `MessageID` = _MessageID;
            UPDATE `Messages` SET `IsDeleted` = 1, `DeletedAt` = NOW(), `Body` = '' WHERE `MessageID` = _MessageID;
            COMMIT;
        ELSE
            SET mykept = IF(EXISTS (SELECT 1 FROM `MessageKept` k WHERE k.`MessageID` = _MessageID), 1, 0);
        END IF;
        SELECT 'deleted' AS _set, _MessageID AS `MessageID`, myconv AS `ConversationID`, 1 AS `ForEveryone`, mykept AS `Kept`,
            (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
              WHERE cm2.`ConversationID` = myconv AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
        SELECT 'files' AS _set, f.`S3Key` FROM tmpDeleteFiles f;
    ELSE
        INSERT IGNORE INTO `MessageHidden` (`MessageID`, `UserID`) VALUES (_MessageID, _UserID);
        SELECT 'deleted' AS _set, _MessageID AS `MessageID`, myconv AS `ConversationID`, 0 AS `ForEveryone`, 0 AS `Kept`,
            CAST(_UserID AS CHAR) AS `MemberIDs`;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmpDeleteFiles;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
