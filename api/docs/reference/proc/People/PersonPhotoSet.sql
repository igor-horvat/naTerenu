USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonPhotoSet`;
DELIMITER $$
CREATE PROCEDURE `PersonPhotoSet`(
    IN _PersonID INT UNSIGNED,
    IN _UserID   INT UNSIGNED,
    -- Built by the API: a PRIVATE key (people/<HouseholdID>/<uuid>.<ext>). NULL = remove.
    IN _S3Key    VARCHAR(500)
)
MyProc:BEGIN
    -- DB 36. A person's photo, private like journal photos: the column holds the KEY and
    -- the API streams it to the family. Whoever may change the person (PersonAccess).
    -- Answers the key it replaced so the API deletes that file.
    -- Codes: 105501 not found, 103001 not a member, 105502 not yours to change.
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myold     VARCHAR(500) DEFAULT NULL;

    CALL `PersonAccess`(_PersonID, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SELECT 105501 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SELECT 103001 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mycanedit = 0 THEN
        SELECT 105502 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT p.`PhotoUrl` INTO myold FROM `People` p WHERE p.`PersonID` = _PersonID;
    UPDATE `People` SET `PhotoUrl` = NULLIF(_S3Key, '') WHERE `PersonID` = _PersonID;
    -- Only a private key is ours to delete; a legacy URL is not.
    SELECT _PersonID AS `PersonID`, IF(NULLIF(_S3Key, '') IS NULL, 0, 1) AS `HasPhoto`,
           IF(myold LIKE 'people/%' OR myold LIKE 'birthdays/%', myold, NULL) AS `OldS3Key`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
