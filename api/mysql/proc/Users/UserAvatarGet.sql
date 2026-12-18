USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserAvatarGet`;
DELIMITER $$
CREATE PROCEDURE `UserAvatarGet`(
    IN _TargetUserID INT UNSIGNED,
    IN _UserID       INT UNSIGNED
)
MyProc:BEGIN
    -- What the avatar proxy needs. Allowed to the account itself only (there are no
    -- shared groups in this product). Anyone else, or no avatar, is "not found"
    -- (115654): whether a stranger HAS a picture is not something to answer either.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mykey  LONGTEXT DEFAULT NULL;

    IF _TargetUserID <> _UserID THEN
        SET mycode = 115654;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT `ProfilePicture` INTO mykey
        FROM `Users` WHERE `UserID` = _TargetUserID AND `DeletedAt` IS NULL LIMIT 1;
    IF IFNULL(mykey, '') NOT LIKE 'avatars/%' THEN
        SET mycode = 115654;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT _TargetUserID AS `UserID`, mykey AS `S3Key`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
