USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessagePhotoGet`;
DELIMITER $$
CREATE PROCEDURE `MessagePhotoGet`(
    IN _PhotoID BIGINT UNSIGNED,
    IN _UserID  INT UNSIGNED
)
MyProc:BEGIN
    -- THE KEY OF ONE PICTURE (weAndMe's MessagePhotoGet; task 18), for GET /chat/photos/:id to stream: only to a member of
    -- THAT conversation (ConversationAccessCheck) whose history reaches the message, and never a picture of a message
    -- deleted for everyone (its copy is the safeguarding contact's: ClubChatKeptOpen). Anything else 117812 (403). Set 'photo'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myconv, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE mykey VARCHAR(255) DEFAULT '';
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors, mydeleted TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycleared BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT mp.`ConversationID`, mp.`MessageID`, mp.`S3Key`, m.`IsDeleted` INTO myconv, mymsg, mykey, mydeleted
        FROM `MessagePhotos` mp INNER JOIN `Messages` m ON m.`MessageID` = mp.`MessageID`
        WHERE mp.`PhotoID` = _PhotoID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 OR mydeleted = 1 THEN
        SELECT 117812 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT 117812 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`ClearedUpToID` INTO mycleared FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = myconv AND cm.`UserID` = _UserID LIMIT 1;
    IF mymsg <= IFNULL(mycleared, 0) OR EXISTS (SELECT 1 FROM `MessageHidden` h WHERE h.`MessageID` = mymsg AND h.`UserID` = _UserID) THEN
        SELECT 117812 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'photo' AS _set, mykey AS `S3Key`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
