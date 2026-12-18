USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessagePhotosSend`;
DELIMITER $$
CREATE PROCEDURE `MessagePhotosSend`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _CaptionEnc     TEXT,             -- the caption's ciphertext, '' = none
    IN _Keys           TEXT,             -- a JSON array of the private keys the API has just stored, in the order picked
    IN _ReplyToID      BIGINT UNSIGNED
)
MyProc:BEGIN
    -- 1 TO 10 PICTURES IN ONE MESSAGE (weAndMe's MessagePhotosSend; task 18), with RULE 6: IN A CONVERSATION WITH MINORS
    -- (HasMinors) PHOTOS ARE OFF unless the club switches them on (Clubs.PhotosInMinorsChats) -- 117810. When on, the sender
    -- has seen who has no "internal photos" consent first (ConversationPhotoCheck); the send is not refused for it. The files
    -- are in S3 already; on any refusal the API deletes them again. Codes: ConversationAccessCheck's | 117810 | 117811 (1..10
    -- keys) | 117840. Set 'message'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors, myphotos TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycount INT DEFAULT 0;
    DECLARE mynewid BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MessagePhotosSend: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`PhotosInMinorsChats` INTO myphotos FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    IF myminors = 1 AND IFNULL(myphotos, 0) = 0 THEN
        SELECT 117810 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Keys IS NULL OR JSON_VALID(_Keys) = 0 THEN
        SELECT 117811 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mycount
        FROM JSON_TABLE(_Keys, '$[*]' COLUMNS (`k` VARCHAR(255) PATH '$')) j
        WHERE IFNULL(j.`k`, '') <> '';
    IF mycount < 1 OR mycount > 10 THEN
        SELECT 117811 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'photos', IFNULL(_CaptionEnc, ''), _ReplyToID, mynewid);
    INSERT INTO `MessagePhotos` (`MessageID`, `ConversationID`, `S3Key`, `SortOrder`)
        SELECT mynewid, _ConversationID, j.`k`, j.`n` - 1
        FROM JSON_TABLE(_Keys, '$[*]' COLUMNS (`n` FOR ORDINALITY, `k` VARCHAR(255) PATH '$')) j
        WHERE IFNULL(j.`k`, '') <> '';
    COMMIT;
    CALL `MessageSentSelect`(mynewid);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
