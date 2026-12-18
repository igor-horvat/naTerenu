USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubConcernHandle`;
DELIMITER $$
CREATE PROCEDURE `ClubConcernHandle`(
    IN _UserID    INT UNSIGNED,
    IN _ConcernID INT UNSIGNED,
    IN _NoteEnc   TEXT          -- what was done, ENCRYPTED by the API ('concern:<ClubID>')
)
MyProc:BEGIN
    -- MARK A CONCERN HANDLED (rule 10; task 18): the safeguarding contact or a president (117838, a 403), with a note
    -- (117834 without). Audited by the API (chat.concern-handle). Set 'concern' { ConcernID, ClubID, Status }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT k.`ClubID`, k.`Status` INTO myclub, mystatus FROM `ConcernReports` k WHERE k.`ConcernID` = _ConcernID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117838 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    IF myiscontact = 0 AND myispres = 0 THEN
        SELECT 117838 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_NoteEnc, '') = '' THEN
        SELECT 117834 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'open' THEN
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
        UPDATE `ConcernReports` SET `Status` = 'handled', `HandledByUserID` = _UserID, `HandledByName` = IFNULL(myname, ''),
               `HandledNoteEnc` = _NoteEnc, `HandledAt` = NOW()
            WHERE `ConcernID` = _ConcernID;
    END IF;
    SELECT 'concern' AS _set, _ConcernID AS `ConcernID`, myclub AS `ClubID`, 'handled' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
