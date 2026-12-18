USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationDirectEnsure`;
DELIMITER $$
CREATE PROCEDURE `ConversationDirectEnsure`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _OtherUserID INT UNSIGNED
)
MyProc:BEGIN
    -- OPEN (OR REOPEN) A PRIVATE CHAT WITH SOMEBODY OF THE CLUB (weAndMe's ConversationEnsure; task 18): RULES 1 AND 4 are
    -- ChatDirectCheck's -- the API REFUSES a private chat between an adult and a minor (117806: the app then offers
    -- "Poruka igraču i roditeljima"), and allows only staff <-> an adult, and parent <-> parent of one group when the club
    -- says so. Idempotent: one conversation per pair per club (SystemKey 'direct:<low>:<high>'); a chat I hid comes back
    -- (empty). Who has no standing in the club is 117809 for anybody, so nobody learns who is a member somewhere.
    -- Codes: 117805 | 117806 | 117807 | 117808 | 117809 | 117003 | 117004 | 117009 (setup, and one of us is not staff).
    -- Set 'conversation' { ConversationID, Created }.
    DECLARE mycode, mywc, mysend INT DEFAULT 0;
    DECLARE mysa, mysb VARCHAR(10) DEFAULT '';
    DECLARE mykey VARCHAR(40) DEFAULT '';
    DECLARE myconv INT UNSIGNED DEFAULT 0;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylast BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConversationDirectEnsure: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ChatDirectCheck`(_ClubID, _UserID, _OtherUserID, mycode, mysa, mysb);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mywc);
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, IF(mysa = 'staff' AND mysb = 'staff', 'staff', 'parents'), mysend);
    IF mysend <> 0 THEN
        SELECT mysend AS exit_code; LEAVE MyProc;
    END IF;
    SET mykey = CONCAT('direct:', LEAST(_UserID, _OtherUserID), ':', GREATEST(_UserID, _OtherUserID));
    START TRANSACTION;
    SELECT c.`ConversationID` INTO myconv FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`SystemKey` = mykey LIMIT 1 FOR UPDATE;
    IF IFNULL(myconv, 0) = 0 THEN
        INSERT INTO `Conversations` (`ClubID`, `Kind`, `SystemKey`, `Title`, `CreatedByUserID`) VALUES (_ClubID, 'direct', mykey, '', _UserID);
        SET myconv = LAST_INSERT_ID(), mycreated = 1;
        INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`) VALUES
            (myconv, _UserID, mysa, 'picked'), (myconv, _OtherUserID, mysb, 'picked');
        INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`) VALUES
            (myconv, _ClubID, _UserID, 'added', 'picked'), (myconv, _ClubID, _OtherUserID, 'added', 'picked');
    ELSE
        SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mylast FROM `Messages` m WHERE m.`ConversationID` = myconv;
        UPDATE `Conversations` SET `ClosedAt` = NULL, `ClosedReason` = '' WHERE `ConversationID` = myconv;
        -- whoever is not in it (any more) is in again, with the history from now; the standings as they are now
        INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
            SELECT myconv, _ClubID, cm.`UserID`, 'added', 'picked' FROM `ConversationMembers` cm
            WHERE cm.`ConversationID` = myconv AND cm.`LeftAt` IS NOT NULL;
        UPDATE `ConversationMembers` SET `LeftAt` = NULL, `LeftReason` = '', `JoinedAt` = NOW(), `ClearedUpToID` = mylast, `LastReadMessageID` = mylast
            WHERE `ConversationID` = myconv AND `LeftAt` IS NOT NULL;
        UPDATE `ConversationMembers` SET `Standing` = IF(`UserID` = _UserID, mysa, mysb), `Source` = 'picked'
            WHERE `ConversationID` = myconv;
        UPDATE `ConversationMembers` SET `HiddenAt` = NULL WHERE `ConversationID` = myconv AND `UserID` = _UserID;
    END IF;
    COMMIT;
    SELECT 'conversation' AS _set, myconv AS `ConversationID`, mycreated AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
