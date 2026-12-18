USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessageReportCreate`;
DELIMITER $$
CREATE PROCEDURE `MessageReportCreate`(
    IN _MessageID BIGINT UNSIGNED,
    IN _UserID    INT UNSIGNED,
    IN _Reason    VARCHAR(20),     -- bullying | inappropriate | contact | other
    IN _NoteEnc   TEXT             -- what the reporter wrote, ENCRYPTED by the API ('chat-report:<ClubID>'), NULL = nothing
)
MyProc:BEGIN
    -- RULE 7: REPORT A MESSAGE (PLAN §4.9; task 18). Anyone who can see a message reports it (not a system line: 117815; not
    -- one already deleted for everyone: 117816) -- also in a read-only conversation: a report is never blocked by the
    -- club's status. A COPY OF THE CIPHERTEXT goes into the report, with the sender and the time, so it is KEPT EVEN IF THE
    -- MESSAGE IS DELETED AFTERWARDS (MessageDelete leaves a reported message's pictures in place). The same person
    -- reporting the same message again while it is open answers the open one (Already 1). The alert chat_report goes to the
    -- club's SAFEGUARDING CONTACT (with an active role) and every PRESIDENT -- its text is the club's name, never the
    -- message. Codes: ConversationAccessCheck's read code | 117815 | 117816 | 117831 (no such reason) | 117840.
    -- Sets: report { ReportID, ClubID, Already }, alerts.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myconv, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind, mymkind VARCHAR(10) DEFAULT '';
    DECLARE myminors, mydeleted TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycleared BIGINT UNSIGNED DEFAULT 0;
    DECLARE myreport, mycontact, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myalready TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MessageReportCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT m.`ConversationID`, m.`Kind`, m.`IsDeleted` INTO myconv, mymkind, mydeleted FROM `Messages` m WHERE m.`MessageID` = _MessageID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`ClearedUpToID` INTO mycleared FROM `ConversationMembers` cm WHERE cm.`ConversationID` = myconv AND cm.`UserID` = _UserID LIMIT 1;
    IF _MessageID <= IFNULL(mycleared, 0) OR mydeleted = 1 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymkind = 'system' THEN
        SELECT 117815 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Reason, '') NOT IN ('bullying', 'inappropriate', 'contact', 'other') THEN
        SELECT 117831 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT r.`ReportID` INTO myreport FROM `MessageReports` r
        WHERE r.`MessageID` = _MessageID AND r.`ByUserID` = _UserID AND r.`Status` = 'open' LIMIT 1;
    IF IFNULL(myreport, 0) > 0 THEN
        SELECT 'report' AS _set, myreport AS `ReportID`, myclub AS `ClubID`, 1 AS `Already`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName`, IFNULL(c.`SafeguardingUserID`, 0) INTO myclubname, mycontact FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    INSERT INTO `MessageReports` (`ClubID`, `ConversationID`, `MessageID`, `ByUserID`, `ByName`, `Reason`, `NoteEnc`,
                                  `MsgKind`, `MsgFromUserID`, `MsgFromName`, `MsgSentAt`, `BodyEnc`)
        SELECT myclub, myconv, m.`MessageID`, _UserID, IFNULL(myname, ''), _Reason, NULLIF(_NoteEnc, ''),
               m.`Kind`, m.`FromUserID`, m.`FromName`, m.`SentAt`, m.`Body`
        FROM `Messages` m WHERE m.`MessageID` = _MessageID;
    SET myreport = LAST_INSERT_ID();
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT x.`UserID`, _UserID, 'chat_report', myreport, LEFT(IFNULL(myclubname, ''), 255)
        FROM (
            SELECT r.`UserID` FROM `ClubRoles` r WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` = 'president'
            UNION
            SELECT r2.`UserID` FROM `ClubRoles` r2 WHERE r2.`ClubID` = myclub AND r2.`Active` = 1 AND r2.`UserID` = mycontact
        ) x
        WHERE x.`UserID` <> _UserID;
    COMMIT;
    SELECT 'report' AS _set, myreport AS `ReportID`, myclub AS `ClubID`, 0 AS `Already`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'chat_report' AND n.`RefID` = myreport;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
