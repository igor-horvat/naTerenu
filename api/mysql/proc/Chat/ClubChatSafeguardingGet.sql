USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChatSafeguardingGet`;
DELIMITER $$
CREATE PROCEDURE `ClubChatSafeguardingGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- "ZAŠTITA DJECE" IN "KLUB" MODE (PLAN §4.9 rules 7, 8, 10; task 18): what the club's SAFEGUARDING CONTACT and its
    -- PRESIDENTS see -- anybody else 117839 (a 403), our admin included (rule 9). NO TEXT IN HERE: a report's or a concern's
    -- words come with ClubChatReportGet / ClubConcernGet, a kept copy's ONLY through ClubChatKeptOpen (the logged request).
    -- Sets:
    --   me       { IsContact, IsPresident, ContactName, ContactSet }
    --   reports  [{ ReportID, CreatedAt, Reason, Status, ByName, MsgFromName, MsgKind, MsgSentAt, MessageDeleted,
    --              ConversationKind, ConversationTitle, HandledByName, HandledAt }]
    --   concerns [{ ConcernID, CreatedAt, ByName, Status, HandledByName, HandledAt }]
    --   kept     (the contact only) [{ KeptID, MessageID, ConversationKind, ConversationTitle, FromName, Kind, SentAt,
    --              DeletedAt, KeptUntil, Opens }]
    --   opens    the log of openings (the president: all of the club's; the contact: their own) [{ OpenID, KeptID,
    --              UserName, Reason, OpenedAt }]
    DECLARE myiscontact, myispres TINYINT UNSIGNED DEFAULT 0;
    CALL `ChatSafeguardingWho`(_ClubID, _UserID, myiscontact, myispres);
    IF myiscontact = 0 AND myispres = 0 THEN
        SELECT 117839 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'me' AS _set, myiscontact AS `IsContact`, myispres AS `IsPresident`,
        IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Clubs` c INNER JOIN `Users` u ON u.`UserID` = c.`SafeguardingUserID`
                 WHERE c.`ClubID` = _ClubID), '') AS `ContactName`,
        IF((SELECT c2.`SafeguardingUserID` FROM `Clubs` c2 WHERE c2.`ClubID` = _ClubID) IS NULL, 0, 1) AS `ContactSet`;
    SELECT 'reports' AS _set, r.`ReportID`, r.`CreatedAt`, r.`Reason`, r.`Status`, r.`ByName`, r.`MsgFromName`, r.`MsgKind`, r.`MsgSentAt`,
        m.`IsDeleted` AS `MessageDeleted`, c.`Kind` AS `ConversationKind`, c.`Title` AS `ConversationTitle`, r.`HandledByName`, r.`HandledAt`
        FROM `MessageReports` r
        INNER JOIN `Messages` m ON m.`MessageID` = r.`MessageID`
        INNER JOIN `Conversations` c ON c.`ConversationID` = r.`ConversationID`
        WHERE r.`ClubID` = _ClubID
        ORDER BY r.`Status` = 'open' DESC, r.`CreatedAt` DESC
        LIMIT 500;
    SELECT 'concerns' AS _set, k.`ConcernID`, k.`CreatedAt`, k.`ByName`, k.`Status`, k.`HandledByName`, k.`HandledAt`
        FROM `ConcernReports` k WHERE k.`ClubID` = _ClubID
        ORDER BY k.`Status` = 'open' DESC, k.`CreatedAt` DESC
        LIMIT 500;
    SELECT 'kept' AS _set, kp.`KeptID`, kp.`MessageID`, c.`Kind` AS `ConversationKind`, c.`Title` AS `ConversationTitle`, kp.`FromName`, kp.`Kind`,
        kp.`SentAt`, kp.`DeletedAt`, kp.`KeptUntil`,
        (SELECT COUNT(*) FROM `MessageKeptOpens` o WHERE o.`KeptID` = kp.`KeptID`) AS `Opens`
        FROM `MessageKept` kp INNER JOIN `Conversations` c ON c.`ConversationID` = kp.`ConversationID`
        WHERE kp.`ClubID` = _ClubID AND myiscontact = 1 AND kp.`KeptUntil` > NOW()
        ORDER BY kp.`DeletedAt` DESC
        LIMIT 500;
    SELECT 'opens' AS _set, o.`OpenID`, o.`KeptID`, o.`UserName`, o.`Reason`, o.`OpenedAt`
        FROM `MessageKeptOpens` o
        WHERE o.`ClubID` = _ClubID AND (myispres = 1 OR o.`UserID` = _UserID)
        ORDER BY o.`OpenedAt` DESC
        LIMIT 500;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
