USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChatKeptOpen`;
DELIMITER $$
CREATE PROCEDURE `ClubChatKeptOpen`(
    IN _UserID INT UNSIGNED,
    IN _KeptID INT UNSIGNED,
    IN _Reason VARCHAR(500)
)
MyProc:BEGIN
    -- RULE 8: OPEN A 90-DAY COPY -- ONLY THROUGH A LOGGED REQUEST WITH A REASON (PLAN §4.9, §9 question 12; task 18). ONLY
    -- the club's SAFEGUARDING CONTACT (with an active role there): not the president, not the board, not our admin
    -- (117833, a 403; also for no such copy). The reason is required (117834: 10..500 characters). A copy past KeptUntil is
    -- gone (117835) -- the daily step removes it. EVERY OPENING IS A MessageKeptOpens ROW, written in this call before the
    -- text is handed out (append-only; the president reads that log, never the text). The API also audits it
    -- (chat.kept-open). Sets: kept { KeptID, ClubID, ConversationID, ConversationKind, ConversationTitle, MessageID, Kind,
    -- FromName, SentAt, DeletedAt, KeptUntil, BodyEnc, OpenID }, photos [{ PhotoID, SortOrder }].
    DECLARE myclub, myconv, myopen INT UNSIGNED DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE myuntil DATETIME DEFAULT NULL;
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChatKeptOpen: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT k.`ClubID`, k.`ConversationID`, k.`MessageID`, k.`KeptUntil` INTO myclub, myconv, mymsg, myuntil
        FROM `MessageKept` k WHERE k.`KeptID` = _KeptID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117833 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    IF myiscontact = 0 THEN
        SELECT 117833 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) < 10 OR CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) > 500 THEN
        SELECT 117834 AS exit_code; LEAVE MyProc;
    END IF;
    IF myuntil <= NOW() THEN
        SELECT 117835 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    INSERT INTO `MessageKeptOpens` (`KeptID`, `MessageID`, `ClubID`, `ConversationID`, `UserID`, `UserName`, `Reason`)
        VALUES (_KeptID, mymsg, myclub, myconv, _UserID, IFNULL(myname, ''), TRIM(_Reason));
    SET myopen = LAST_INSERT_ID();
    COMMIT;
    SELECT 'kept' AS _set, k.`KeptID`, k.`ClubID`, k.`ConversationID`, c.`Kind` AS `ConversationKind`, c.`Title` AS `ConversationTitle`,
        k.`MessageID`, k.`Kind`, k.`FromName`, k.`SentAt`, k.`DeletedAt`, k.`KeptUntil`, k.`BodyEnc`, myopen AS `OpenID`
        FROM `MessageKept` k INNER JOIN `Conversations` c ON c.`ConversationID` = k.`ConversationID`
        WHERE k.`KeptID` = _KeptID;
    SELECT 'photos' AS _set, mp.`PhotoID`, mp.`SortOrder` FROM `MessagePhotos` mp WHERE mp.`MessageID` = mymsg ORDER BY mp.`SortOrder`, mp.`PhotoID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
