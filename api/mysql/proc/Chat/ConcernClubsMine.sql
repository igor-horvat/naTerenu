USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConcernClubsMine`;
DELIMITER $$
CREATE PROCEDURE `ConcernClubsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUBS A CONCERN CAN GO TO from ☰ (rule 10; task 18): every club (not requested) where I have standing in the chat --
    -- a club role, my own record (16+), a full guardian of a member --, with who receives it there: the safeguarding
    -- contact's NAME (no contact detail), or "the president" when none is set. Set 'clubs' { ClubID, ClubName, ContactName,
    -- ContactSet }.
    SELECT 'clubs' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`,
        IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u
                 INNER JOIN `ClubRoles` r ON r.`UserID` = u.`UserID` AND r.`ClubID` = c.`ClubID` AND r.`Active` = 1
                 WHERE u.`UserID` = c.`SafeguardingUserID` LIMIT 1), '') AS `ContactName`,
        IF(EXISTS (SELECT 1 FROM `ClubRoles` r2 WHERE r2.`ClubID` = c.`ClubID` AND r2.`UserID` = c.`SafeguardingUserID` AND r2.`Active` = 1), 1, 0) AS `ContactSet`
    FROM `Clubs` c
    WHERE c.`Status` <> 'requested'
      AND (EXISTS (SELECT 1 FROM `ClubRoles` r3 WHERE r3.`ClubID` = c.`ClubID` AND r3.`UserID` = _UserID AND r3.`Active` = 1)
           OR EXISTS (SELECT 1 FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` = _UserID
                       WHERE m.`ClubID` = c.`ClubID` AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
                         AND m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= CURDATE() - INTERVAL 16 YEAR)
           OR EXISTS (SELECT 1 FROM `ClubMembers` m2
                       INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = m2.`PersonID` AND gd.`AdultUserID` = _UserID AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
                       WHERE m2.`ClubID` = c.`ClubID` AND (m2.`LeftDate` IS NULL OR m2.`LeftDate` > CURDATE())))
    ORDER BY c.`ShortName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
