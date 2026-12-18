USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonPhotoGet`;
DELIMITER $$
CREATE PROCEDURE `PersonPhotoGet`(
    IN _PersonID INT UNSIGNED,
    IN _UserID   INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. What the photo proxy needs, for a member of the family. A private key
    -- under 'people/' or (from before DB 36) 'birthdays/'. No photo = 105501 too.
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE mykey     VARCHAR(500) DEFAULT NULL;

    CALL `PersonAccess`(_PersonID, _UserID, myhouse, myrole, mycanedit);
    SELECT p.`PhotoUrl` INTO mykey FROM `People` p WHERE p.`PersonID` = _PersonID LIMIT 1;
    IF myhouse = 0 OR NOT (IFNULL(mykey, '') LIKE 'people/%' OR IFNULL(mykey, '') LIKE 'birthdays/%') THEN
        SELECT 105501 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SELECT 103001 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT _PersonID AS `PersonID`, mykey AS `S3Key`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
