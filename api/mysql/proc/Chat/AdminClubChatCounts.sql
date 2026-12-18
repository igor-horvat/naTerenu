USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubChatCounts`;
DELIMITER $$
CREATE PROCEDURE `AdminClubChatCounts`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN'S VIEW OF A CLUB'S CHAT (PLAN §2.1 "our admin never sees chat texts", §4.9 rule 9; task 18): COUNTS ONLY --
    -- how many conversations of each kind, members, messages, the last message's time, reports and concerns by status,
    -- kept copies. No text, no name, no conversation title, no person (chat.spec.ts holds the columns). Our admin (Role 0)
    -- only (115203). Set 'chat' { Conversations, Groups, Parents, Custom, Player, Direct, Members, Messages, LastMessageAt,
    -- ReportsOpen, ReportsHandled, ConcernsOpen, ConcernsHandled, Kept }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT u.`Role` INTO mysysrole FROM `Users` u WHERE u.`UserID` = _AdminUserID AND u.`DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'chat' AS _set,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID) AS `Conversations`,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'group') AS `Groups`,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'parents') AS `Parents`,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'custom') AS `Custom`,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'player') AS `Player`,
        (SELECT COUNT(*) FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'direct') AS `Direct`,
        (SELECT COUNT(*) FROM `ConversationMembers` cm INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID`
          WHERE c.`ClubID` = _ClubID AND cm.`LeftAt` IS NULL) AS `Members`,
        (SELECT COUNT(*) FROM `Messages` m WHERE m.`ClubID` = _ClubID AND m.`Kind` <> 'system') AS `Messages`,
        (SELECT MAX(m.`SentAt`) FROM `Messages` m WHERE m.`ClubID` = _ClubID) AS `LastMessageAt`,
        (SELECT COUNT(*) FROM `MessageReports` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'open') AS `ReportsOpen`,
        (SELECT COUNT(*) FROM `MessageReports` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'handled') AS `ReportsHandled`,
        (SELECT COUNT(*) FROM `ConcernReports` k WHERE k.`ClubID` = _ClubID AND k.`Status` = 'open') AS `ConcernsOpen`,
        (SELECT COUNT(*) FROM `ConcernReports` k WHERE k.`ClubID` = _ClubID AND k.`Status` = 'handled') AS `ConcernsHandled`,
        (SELECT COUNT(*) FROM `MessageKept` k WHERE k.`ClubID` = _ClubID) AS `Kept`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
