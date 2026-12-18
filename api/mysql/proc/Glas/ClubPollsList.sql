USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPollsList`;
DELIMITER $$
CREATE PROCEDURE `ClubPollsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- A CLUB'S POLLS FOR THOSE WHO ASK (task 24; srv's Ankete i odluke, the app's "Klub" ☰ › Ankete): the president and the
    -- secretary every poll of the club; a coach / team manager the ones they asked. 117001 no role; 117961 a role that asks
    -- nobody (the treasurer alone). Counts only (asked, answered): who chose what is PollGet's, for a named poll.
    -- Sets: access { Role, CanAsk, ClubStatus }, polls.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myany, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myany);
    IF myfound = 0 OR myany = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF (mypres + mysec + mycoach + mymgr) = 0 THEN
        SELECT 117961 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres + mysec > 0, 1, 0);
    SELECT 'access' AS _set, IF(mypres = 1, 'president', IF(mysec = 1, 'secretary', IF(mycoach = 1, 'coach', 'team_manager'))) AS `Role`,
           IF(mystatus = 'active', 1, 0) AS `CanAsk`, mystatus AS `ClubStatus`, myboard AS `Board`;
    SELECT 'polls' AS _set, p.`PollID`, p.`Question`, p.`Scope`, p.`ToParents`, p.`ToPlayers`, p.`ToCoaches`, p.`ToBoard`, p.`Multiple`,
           p.`Anonymous`, p.`ResultsWhen`, DATE_FORMAT(p.`ClosesAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosesAt`,
           DATE_FORMAT(p.`ClosedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`,
           IF(p.`ClosedAt` IS NOT NULL OR p.`ClosesAt` <= UTC_TIMESTAMP(), 1, 0) AS `IsClosed`,
           DATE_FORMAT(p.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`, p.`AuthorName`, p.`AuthorRole`,
           IF(p.`AuthorUserID` = _UserID, 1, 0) AS `IsMine`, p.`RecipientCount` AS `Recipients`,
           (SELECT COUNT(r.`AnsweredAt`) FROM `PollRecipients` r WHERE r.`PollID` = p.`PollID`) AS `Answered`,
           IFNULL((SELECT GROUP_CONCAT(IF(t.`Kind` = 'group', (SELECT g.`Name` FROM `ClubGroups` g WHERE g.`GroupID` = t.`RefID`),
                                         (SELECT s.`Sport` FROM `Sections` s WHERE s.`SectionID` = t.`RefID`)) ORDER BY t.`RefID` SEPARATOR ', ')
                   FROM `PollTargets` t WHERE t.`PollID` = p.`PollID`), '') AS `Targets`
        FROM `Polls` p
        WHERE p.`ClubID` = _ClubID AND (myboard = 1 OR p.`AuthorUserID` = _UserID)
        ORDER BY p.`CreatedAt` DESC, p.`PollID` DESC
        LIMIT 300;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
