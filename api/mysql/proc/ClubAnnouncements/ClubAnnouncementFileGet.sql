USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementFileGet`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementFileGet`(
    IN _UserID INT UNSIGNED,
    IN _FileID INT UNSIGNED
)
MyProc:BEGIN
    -- AN ATTACHMENT, for whoever may read its announcement (ClubAnnouncementAccess); a WITHDRAWN one's only for its author
    -- and the board. Anybody else, or no such file: 117860 (a 403). The API streams the key; nothing here is public.
    -- Sets: file { FileID, AnnouncementID, S3Key, FileName, MimeType, SizeBytes }.
    DECLARE myann, myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, myauth, myboard, mywd TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT f.`AnnouncementID` INTO myann FROM `ClubAnnouncementFiles` f WHERE f.`FileID` = _FileID LIMIT 1;
    IF IFNULL(myann, 0) = 0 THEN
        SELECT 117860 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAnnouncementAccess`(_UserID, myann, myclub, myrec, myauth, myboard, mywd);
    IF myclub = 0 OR (myrec + myauth + myboard) = 0 OR (mywd = 1 AND (myauth + myboard) = 0) THEN
        SELECT 117860 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, f.`FileID`, f.`AnnouncementID`, f.`S3Key`, f.`FileName`, f.`MimeType`, f.`SizeBytes`
        FROM `ClubAnnouncementFiles` f WHERE f.`FileID` = _FileID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
