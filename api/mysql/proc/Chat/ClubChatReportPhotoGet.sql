USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChatReportPhotoGet`;
DELIMITER $$
CREATE PROCEDURE `ClubChatReportPhotoGet`(
    IN _UserID   INT UNSIGNED,
    IN _ReportID INT UNSIGNED,
    IN _PhotoID  BIGINT UNSIGNED
)
MyProc:BEGIN
    -- A PICTURE OF A REPORTED MESSAGE (rule 7; task 18): the safeguarding contact and the presidents of the report's club,
    -- a picture of THAT message only (117832, a 403, otherwise). Set 'photo' { S3Key }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE mykey VARCHAR(255) DEFAULT '';
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT r.`ClubID`, r.`MessageID` INTO myclub, mymsg FROM `MessageReports` r WHERE r.`ReportID` = _ReportID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117832 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    SELECT mp.`S3Key` INTO mykey FROM `MessagePhotos` mp WHERE mp.`PhotoID` = _PhotoID AND mp.`MessageID` = mymsg LIMIT 1;
    IF (myiscontact = 0 AND myispres = 0) OR IFNULL(mykey, '') = '' THEN
        SELECT 117832 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'photo' AS _set, mykey AS `S3Key`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
