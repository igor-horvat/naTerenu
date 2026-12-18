USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationPhotoGet`;
DELIMITER $$
CREATE PROCEDURE `ConversationPhotoGet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- DB 50. The key of a group's photo, for GET /messages/:ConversationID/photo to
    -- stream -- to a member of that group only (ConversationAccessCheck). Set 'photo';
    -- no row when the group has none (the API answers 104215).
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';

    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT 'photo' AS _set, c.`PhotoS3Key` AS `S3Key`
        FROM `Conversations` c
        WHERE c.`ConversationID` = _ConversationID AND c.`PhotoS3Key` IS NOT NULL;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
