USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubConcernGet`;
DELIMITER $$
CREATE PROCEDURE `ClubConcernGet`(
    IN _UserID    INT UNSIGNED,
    IN _ConcernID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE CONCERN (rule 10; task 18), for the club's safeguarding contact and its presidents only (117838, a 403, also for no
    -- such concern). BodyEnc / HandledNoteEnc are CIPHERTEXT ('concern:<ClubID>'), decrypted by the API.
    -- Set 'concern' { ConcernID, ClubID, ByName, BodyEnc, Status, HandledByName, HandledAt, HandledNoteEnc, CreatedAt }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT k.`ClubID` INTO myclub FROM `ConcernReports` k WHERE k.`ConcernID` = _ConcernID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117838 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    IF myiscontact = 0 AND myispres = 0 THEN
        SELECT 117838 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'concern' AS _set, k.`ConcernID`, k.`ClubID`, k.`ByName`, k.`BodyEnc`, k.`Status`, k.`HandledByName`, k.`HandledAt`, k.`HandledNoteEnc`, k.`CreatedAt`
        FROM `ConcernReports` k WHERE k.`ConcernID` = _ConcernID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
