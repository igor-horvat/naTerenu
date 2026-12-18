USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessageSend`;
DELIMITER $$
CREATE PROCEDURE `MessageSend`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _BodyEnc        TEXT,             -- THE CIPHERTEXT of the text (the API encrypted it for 'chat:<ConversationID>')
    IN _ReplyToID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- SEND A TEXT (weAndMe's MessageSend; task 18). ConversationAccessCheck decides who may read and write. The body is
    -- stored as it came -- ciphertext -- and never looked into. Codes: 117801 (403) | 117009 | 117003 | 117004 | 117802 |
    -- a direct chat's rule code | 117803 nothing to send | 117840. Set 'message' (MessageSentSelect).
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mynewid BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MessageSend: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_BodyEnc, '') = '' THEN
        SELECT 117803 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'text', _BodyEnc, _ReplyToID, mynewid);
    COMMIT;
    CALL `MessageSentSelect`(mynewid);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
