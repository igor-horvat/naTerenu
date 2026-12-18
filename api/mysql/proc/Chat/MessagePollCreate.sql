USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessagePollCreate`;
DELIMITER $$
CREATE PROCEDURE `MessagePollCreate`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _QuestionEnc    TEXT,       -- the question's ciphertext
    IN _OptionsEnc     TEXT,       -- a JSON array of 2..10 option ciphertexts, in order (the API checked they differ)
    IN _IsMultiple     TINYINT,
    IN _CloseAt        DATETIME    -- UTC; NULL = open until its maker closes it
)
MyProc:BEGIN
    -- A POLL IN A CONVERSATION (weAndMe's MessagePollCreate; task 18): the question is the message's Body, 2..10 options
    -- (117817; that they differ is checked by the API on the plain text, before it encrypts them: chatRules.ts
    -- pollOptionsValid), single or multiple choice, an optional closing time in the future (117818). Not the club's formal
    -- polls (task 24). Set 'message'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycount INT DEFAULT 0;
    DECLARE mynewid BIGINT UNSIGNED DEFAULT 0;
    DECLARE mypoll INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MessagePollCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_QuestionEnc, '') = '' THEN
        SELECT 117803 AS exit_code; LEAVE MyProc;
    END IF;
    IF _OptionsEnc IS NULL OR JSON_VALID(_OptionsEnc) = 0 THEN
        SELECT 117817 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mycount
        FROM JSON_TABLE(_OptionsEnc, '$[*]' COLUMNS (`t` VARCHAR(700) PATH '$')) j WHERE IFNULL(j.`t`, '') <> '';
    IF mycount < 2 OR mycount > 10 OR mycount <> JSON_LENGTH(_OptionsEnc) THEN
        SELECT 117817 AS exit_code; LEAVE MyProc;
    END IF;
    IF _CloseAt IS NOT NULL AND _CloseAt <= UTC_TIMESTAMP() THEN
        SELECT 117818 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'poll', _QuestionEnc, NULL, mynewid);
    INSERT INTO `MessagePolls` (`MessageID`, `IsMultiple`, `CloseAt`) VALUES (mynewid, IF(IFNULL(_IsMultiple, 0) = 1, 1, 0), _CloseAt);
    SET mypoll = LAST_INSERT_ID();
    INSERT INTO `MessagePollOptions` (`PollID`, `SortOrder`, `Text`)
        SELECT mypoll, j.`n` - 1, j.`t`
        FROM JSON_TABLE(_OptionsEnc, '$[*]' COLUMNS (`n` FOR ORDINALITY, `t` VARCHAR(700) PATH '$')) j
        ORDER BY j.`n`;
    COMMIT;
    CALL `MessageSentSelect`(mynewid);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
