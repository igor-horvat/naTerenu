USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MembersMine`;
DELIMITER $$
CREATE PROCEDURE `MembersMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- MY MEMBERSHIPS AND MY CHILDREN'S (PLAN §4.0, §4.1 "guardians and the member read their own"):
    -- the member records whose PERSON is mine, or a child I have an active guardian link to -- the
    -- clubs where I am "only a parent" (GET /clubs lists the clubs where I hold a club role).
    -- The rule is MemberAccessCheck's, applied to a list (as PersonsMine is PersonAccessCheck's):
    -- 'own' wins over a link; an ended link gives nothing; a record nobody claimed is nobody's.
    --   own, full   the number, the category, the groups, left or not
    --   helper      the name, the club and the groups (the schedule needs them); nothing else
    -- A club that is not yet active (requested, setup) shows nothing to parents.
    -- CanSeeList = this is MY OWN record, I am of full age and still a member: the app then offers
    -- the members list (ClubMembersForMembers decides again, and by the club's switch).
    -- Sets: members.
    SELECT 'members' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, m.`PersonID`,
        m.`Name`, m.`Surname`, x.`Level`,
        IF(x.`Level` = 'helper', NULL, m.`MemberNo`) AS `MemberNo`,
        IF(x.`Level` = 'helper', NULL, m.`Category`) AS `Category`,
        IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`,
        IF(x.`Level` = 'own' AND m.`LeftDate` IS NULL AND m.`BirthDate` IS NOT NULL
           AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 18, 1, 0) AS `CanSeeList`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`
        FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN (
            SELECT p.`PersonID`, 'own' AS `Level` FROM `Persons` p WHERE p.`UserID` = _UserID
            UNION ALL
            SELECT g.`ChildPersonID`, g.`Level` FROM `Guardians` g
                WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
                  AND NOT EXISTS (SELECT 1 FROM `Persons` o WHERE o.`PersonID` = g.`ChildPersonID` AND o.`UserID` = _UserID)
        ) x ON x.`PersonID` = m.`PersonID`
        WHERE IFNULL(_UserID, 0) > 0
        ORDER BY (x.`Level` = 'own') DESC, m.`Name`, m.`Surname`, c.`ShortName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
