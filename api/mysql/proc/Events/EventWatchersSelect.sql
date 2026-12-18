USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventWatchersSelect`;
DELIMITER $$
CREATE PROCEDURE `EventWatchersSelect`(
    IN _EventID INT UNSIGNED
)
MyProc:BEGIN
    -- WHO HAS THIS EVENT ON AN OPEN SCREEN (task 16): the adults (the member's own account, every guardian and helper) of
    -- the members now in the event's groups, while the club shows events to parents (active / paused). The controller
    -- sends each `events:changed` on the socket, so "Raspored" follows a change at once; the club's room gets
    -- `club:changed` 'events'. Nothing is written. Internal; selects 'watchers'.
    SELECT 'watchers' AS _set, x.`UserID`
    FROM (
        SELECT p.`UserID` FROM `EventGroups` eg
            INNER JOIN `MemberGroups` mg ON mg.`GroupID` = eg.`GroupID` AND mg.`ToDate` IS NULL
            INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`LeftDate` IS NULL
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
            WHERE eg.`EventID` = _EventID
        UNION
        SELECT g.`AdultUserID` FROM `EventGroups` eg
            INNER JOIN `MemberGroups` mg ON mg.`GroupID` = eg.`GroupID` AND mg.`ToDate` IS NULL
            INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`LeftDate` IS NULL
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
            WHERE eg.`EventID` = _EventID
    ) x
    WHERE EXISTS (SELECT 1 FROM `Events` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
                  WHERE e.`EventID` = _EventID AND c.`Status` IN ('active', 'paused'))
    LIMIT 2000;
END $$

DELIMITER ;
