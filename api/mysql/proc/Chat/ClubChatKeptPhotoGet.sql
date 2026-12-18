USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChatKeptPhotoGet`;
DELIMITER $$
CREATE PROCEDURE `ClubChatKeptPhotoGet`(
    IN _UserID  INT UNSIGNED,
    IN _KeptID  INT UNSIGNED,
    IN _PhotoID BIGINT UNSIGNED
)
MyProc:BEGIN
    -- A PICTURE OF A KEPT COPY (rule 8; task 18): the safeguarding contact only, and only within an hour of a LOGGED
    -- opening of that copy by them (ClubChatKeptOpen) -- 117833, a 403, otherwise. Set 'photo' { S3Key }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE mykey VARCHAR(255) DEFAULT '';
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT k.`ClubID`, k.`MessageID` INTO myclub, mymsg FROM `MessageKept` k WHERE k.`KeptID` = _KeptID AND k.`KeptUntil` > NOW() LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117833 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    SELECT mp.`S3Key` INTO mykey FROM `MessagePhotos` mp WHERE mp.`PhotoID` = _PhotoID AND mp.`MessageID` = mymsg LIMIT 1;
    IF myiscontact = 0 OR IFNULL(mykey, '') = ''
       OR NOT EXISTS (SELECT 1 FROM `MessageKeptOpens` o WHERE o.`KeptID` = _KeptID AND o.`UserID` = _UserID AND o.`OpenedAt` > NOW() - INTERVAL 1 HOUR) THEN
        SELECT 117833 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'photo' AS _set, mykey AS `S3Key`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
