USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChatReportGet`;
DELIMITER $$
CREATE PROCEDURE `ClubChatReportGet`(
    IN _UserID   INT UNSIGNED,
    IN _ReportID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE REPORTED MESSAGE (PLAN §4.9 rule 7; task 18), for the club's safeguarding contact and its presidents only (117832,
    -- a 403, for anybody else and for no such report). The report's OWN COPY of the message (BodyEnc: kept even if the
    -- message was deleted since), the reporter's note and the handling note -- all CIPHERTEXT, decrypted by the API --, and
    -- the message's pictures (still there while a report names the message: GET /chat/reports/:id/photos/:photoId).
    -- Sets: report { ReportID, ClubID, ConversationID, ConversationKind, ConversationTitle, MessageID, Reason, NoteEnc, ByName,
    -- MsgKind, MsgFromName, MsgSentAt, BodyEnc, MessageDeleted, Status, HandledByName, HandledAt, HandledNoteEnc, CreatedAt },
    -- photos [{ PhotoID, SortOrder }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT r.`ClubID`, r.`MessageID` INTO myclub, mymsg FROM `MessageReports` r WHERE r.`ReportID` = _ReportID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117832 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatSafeguardingWho`(myclub, _UserID, myiscontact, myispres);
    IF myiscontact = 0 AND myispres = 0 THEN
        SELECT 117832 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'report' AS _set, r.`ReportID`, r.`ClubID`, r.`ConversationID`, c.`Kind` AS `ConversationKind`, c.`Title` AS `ConversationTitle`,
        r.`MessageID`, r.`Reason`, r.`NoteEnc`, r.`ByName`, r.`MsgKind`, r.`MsgFromName`, r.`MsgSentAt`, r.`BodyEnc`,
        m.`IsDeleted` AS `MessageDeleted`, r.`Status`, r.`HandledByName`, r.`HandledAt`, r.`HandledNoteEnc`, r.`CreatedAt`
        FROM `MessageReports` r
        INNER JOIN `Conversations` c ON c.`ConversationID` = r.`ConversationID`
        INNER JOIN `Messages` m ON m.`MessageID` = r.`MessageID`
        WHERE r.`ReportID` = _ReportID;
    SELECT 'photos' AS _set, mp.`PhotoID`, mp.`SortOrder` FROM `MessagePhotos` mp WHERE mp.`MessageID` = mymsg ORDER BY mp.`SortOrder`, mp.`PhotoID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
