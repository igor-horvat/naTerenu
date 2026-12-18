USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChatReportHandle`;
DELIMITER $$
CREATE PROCEDURE `ClubChatReportHandle`(
    IN _UserID   INT UNSIGNED,
    IN _ReportID INT UNSIGNED,
    IN _NoteEnc  TEXT            -- what was done, ENCRYPTED by the API ('chat-report:<ClubID>')
)
MyProc:BEGIN
    -- MARK A REPORT HANDLED (rule 7; task 18): the safeguarding contact or a president (117832, a 403), with a note (the
    -- API requires 3..1000 characters before it encrypts). Handled once; the copy stays. Audited by the API
    -- (chat.report-handle). Set 'report' { ReportID, ClubID, Status }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT r.`ClubID`, r.`Status` INTO myclub, mystatus FROM `MessageReports` r WHERE r.`ReportID` = _ReportID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117832 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    IF myiscontact = 0 AND myispres = 0 THEN
        SELECT 117832 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_NoteEnc, '') = '' THEN
        SELECT 117834 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'open' THEN
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
        UPDATE `MessageReports` SET `Status` = 'handled', `HandledByUserID` = _UserID, `HandledByName` = IFNULL(myname, ''),
               `HandledNoteEnc` = _NoteEnc, `HandledAt` = NOW()
            WHERE `ReportID` = _ReportID;
    END IF;
    SELECT 'report' AS _set, _ReportID AS `ReportID`, myclub AS `ClubID`, 'handled' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
