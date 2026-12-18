USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessagePhotoGet`;
DELIMITER $$
CREATE PROCEDURE `MessagePhotoGet`(
    IN _PhotoID BIGINT UNSIGNED,
    IN _UserID  INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. The key of one picture in a chat, for GET /messages/photos/:PhotoID to
    -- stream. Only to a member of THAT conversation who is still in the family
    -- (ConversationAccessCheck) and whose history reaches the message -- somebody
    -- added to a group later cannot open an older picture by guessing its id.
    -- Anything else is "not found" (104215). Set 'photo'.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myconvid  INT UNSIGNED DEFAULT 0;
    DECLARE mymsgid   BIGINT UNSIGNED DEFAULT 0;
    DECLARE mykey     VARCHAR(255) DEFAULT '';
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';
    DECLARE mycleared BIGINT UNSIGNED DEFAULT 0;

    SELECT mp.`ConversationID`, mp.`MessageID`, mp.`S3Key` INTO myconvid, mymsgid, mykey
        FROM `MessagePhotos` mp WHERE mp.`PhotoID` = _PhotoID LIMIT 1;
    IF myconvid = 0 THEN
        SET mycode = 104215;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ConversationAccessCheck`(myconvid, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SET mycode = 104215;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT cm.`ClearedUpToID` INTO mycleared
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = myconvid AND cm.`UserID` = _UserID;
    IF mymsgid <= mycleared THEN
        SET mycode = 104215;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT 'photo' AS _set, mykey AS `S3Key`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
