USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollsMine`;
DELIMITER $$
CREATE PROCEDURE `PollsMine`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED   -- 0 = every club
)
MyProc:BEGIN
    -- MY POLLS (task 24; the app's Poruke › Ankete and Početna): the polls ASKED OF ME (a PollRecipients row: one per account, Via =
    -- through which children) and the ones I ASKED (while I still ask in that club), newest first, at most 200.
    -- Per row: IsClosed, AnsweredAt (mine), IsRecipient, IsMine, and -- for my own -- the counts. Never anyone else's answer.
    -- Sets: polls, unread { Open: asked of me, still open, not answered }.
    SELECT 'polls' AS _set, p.`PollID`, p.`ClubID`, c.`ShortName` AS `ClubName`, p.`Question`, p.`Multiple`, p.`Anonymous`, p.`ResultsWhen`,
           DATE_FORMAT(p.`ClosesAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosesAt`, DATE_FORMAT(p.`ClosedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`,
           IF(p.`ClosedAt` IS NOT NULL OR p.`ClosesAt` <= UTC_TIMESTAMP(), 1, 0) AS `IsClosed`,
           DATE_FORMAT(p.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`, p.`AuthorName`, p.`AuthorRole`,
           IF(r.`RecipientID` IS NULL, 0, 1) AS `IsRecipient`, IF(p.`AuthorUserID` = _UserID, 1, 0) AS `IsMine`,
           DATE_FORMAT(r.`AnsweredAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AnsweredAt`, IFNULL(r.`Kinds`, '') AS `Kinds`, r.`Via`,
           IF(p.`AuthorUserID` = _UserID, p.`RecipientCount`, NULL) AS `Recipients`,
           IF(p.`AuthorUserID` = _UserID, (SELECT COUNT(x.`AnsweredAt`) FROM `PollRecipients` x WHERE x.`PollID` = p.`PollID`), NULL) AS `Answered`
        FROM `Polls` p
        INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID`
        LEFT JOIN `PollRecipients` r ON r.`PollID` = p.`PollID` AND r.`UserID` = _UserID
        WHERE IFNULL(_UserID, 0) > 0 AND (IFNULL(_ClubID, 0) = 0 OR p.`ClubID` = _ClubID)
          -- task 26: a CLOSED club's polls are gone for its members and parents (PLAN §3.1); its board keeps reading them
          AND ((r.`RecipientID` IS NOT NULL AND (c.`Status` <> 'closed' OR EXISTS (SELECT 1 FROM `ClubRoles` cr0 WHERE cr0.`ClubID` = p.`ClubID` AND cr0.`UserID` = _UserID AND cr0.`Active` = 1)))
               OR (p.`AuthorUserID` = _UserID AND EXISTS (SELECT 1 FROM `ClubRoles` cr WHERE cr.`ClubID` = p.`ClubID` AND cr.`UserID` = _UserID
                                                          AND cr.`Active` = 1 AND cr.`Role` IN ('president', 'secretary', 'coach', 'team_manager'))))
        ORDER BY p.`CreatedAt` DESC, p.`PollID` DESC
        LIMIT 200;
    SELECT 'unread' AS _set, COUNT(*) AS `Open`
        FROM `PollRecipients` r
        INNER JOIN `Polls` p ON p.`PollID` = r.`PollID` AND p.`ClosedAt` IS NULL AND p.`ClosesAt` > UTC_TIMESTAMP()
        INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID` AND c.`Status` <> 'closed'
        WHERE r.`UserID` = _UserID AND r.`AnsweredAt` IS NULL AND IFNULL(_UserID, 0) > 0
          AND (IFNULL(_ClubID, 0) = 0 OR p.`ClubID` = _ClubID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
