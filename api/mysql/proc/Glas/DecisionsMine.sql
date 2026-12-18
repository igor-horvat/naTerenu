USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DecisionsMine`;
DELIMITER $$
CREATE PROCEDURE `DecisionsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- THE DECISIONS I MAY READ, IN ALL MY CLUBS (task 24; the app's ☰ › Odluke): DecisionAccess's rule applied to a list (as
    -- MembersMine is MemberAccessCheck's) -- a club where I hold a role (the board: every decision; other staff: the published
    -- ones), and a club where I am a member with my own account or a FULL guardian of a member who has not left (the published
    -- ones; only an active / paused / closed club). A helper only: nothing. Newest first, at most 300.
    -- Sets: clubs [{ ClubID, ClubName, Board, CanEnter }], decisions.
    DROP TEMPORARY TABLE IF EXISTS `tmpDecClubs`;
    CREATE TEMPORARY TABLE `tmpDecClubs` (
        `ClubID`    int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Board`     tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `CanEnter`  tinyint(1) UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT INTO `tmpDecClubs` (`ClubID`, `Board`, `CanEnter`)
        SELECT r.`ClubID`, MAX(r.`Role` IN ('president', 'treasurer', 'secretary')), MAX(r.`Role` IN ('president', 'secretary'))
        FROM `ClubRoles` r WHERE r.`UserID` = _UserID AND r.`Active` = 1 AND IFNULL(_UserID, 0) > 0
        GROUP BY r.`ClubID`;
    INSERT IGNORE INTO `tmpDecClubs` (`ClubID`)
        SELECT DISTINCT m.`ClubID`
        FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        WHERE (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()) AND m.`PersonID` IS NOT NULL AND IFNULL(_UserID, 0) > 0
          AND (EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = m.`PersonID` AND p.`UserID` = _UserID)
               OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = _UserID
                              AND g.`EndedAt` IS NULL AND g.`Level` = 'full'));
    SELECT 'clubs' AS _set, t.`ClubID`, c.`ShortName` AS `ClubName`, t.`Board`, t.`CanEnter`
        FROM `tmpDecClubs` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID`
        ORDER BY c.`ShortName`;
    SELECT 'decisions' AS _set, d.`DecisionID`, d.`ClubID`, c.`ShortName` AS `ClubName`, d.`Year`, d.`Number`,
           CONCAT(d.`Number`, '/', d.`Year`) AS `Label`, d.`Body`, DATE_FORMAT(d.`SessionDate`, '%Y-%m-%d') AS `SessionDate`, d.`Session`,
           d.`Title`, LEFT(d.`Text`, 240) AS `Text`, d.`Visibility`, d.`ReplaceKind`,
           IFNULL((SELECT CONCAT(o.`Number`, '/', o.`Year`) FROM `Decisions` o WHERE o.`DecisionID` = d.`ReplacesDecisionID`), '') AS `ReplacesLabel`,
           IFNULL((SELECT CONCAT(n.`Number`, '/', n.`Year`) FROM `Decisions` n WHERE n.`ReplacesDecisionID` = d.`DecisionID`), '') AS `ReplacedByLabel`,
           IFNULL((SELECT n.`ReplaceKind` FROM `Decisions` n WHERE n.`ReplacesDecisionID` = d.`DecisionID`), '') AS `ReplacedByKind`,
           (SELECT COUNT(*) FROM `DecisionFiles` f WHERE f.`DecisionID` = d.`DecisionID`) AS `Files`
        FROM `Decisions` d
        INNER JOIN `tmpDecClubs` t ON t.`ClubID` = d.`ClubID`
        INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`
        WHERE t.`Board` = 1 OR d.`Visibility` = 'members'
        ORDER BY d.`SessionDate` DESC, d.`Year` DESC, d.`Number` DESC
        LIMIT 300;
    DROP TEMPORARY TABLE IF EXISTS `tmpDecClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
