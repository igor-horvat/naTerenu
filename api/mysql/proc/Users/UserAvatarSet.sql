USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserAvatarSet`;
DELIMITER $$
CREATE PROCEDURE `UserAvatarSet`(
    IN _UserID INT UNSIGNED,
    -- Built by the API: avatars/<uuid>.<ext>, a PRIVATE object. Never from the client.
    -- NULL = remove the avatar.
    IN _S3Key  VARCHAR(500)
)
MyProc:BEGIN
    -- The caller's own avatar (2026-10-12: avatars are private, streamed by
    -- GET /user/avatar/:UserID to the account itself). Answers the value it
    -- replaced so the API deletes that file at once.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myuserid INT UNSIGNED DEFAULT 0;
    DECLARE myold LONGTEXT DEFAULT NULL;

    SELECT `UserID`, `ProfilePicture` INTO myuserid, myold
        FROM `Users` WHERE `UserID` = _UserID AND `DeletedAt` IS NULL LIMIT 1;
    IF myuserid = 0 THEN
        SET mycode = 107001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `Users` SET `ProfilePicture` = NULLIF(_S3Key, '') WHERE `UserID` = myuserid;

    -- Only an avatars/ key is ours to delete; a legacy URL or data URI is not a key.
    SELECT IF(myold LIKE 'avatars/%', myold, NULL) AS `OldS3Key`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
