USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberInvitesMine`;
DELIMITER $$
CREATE PROCEDURE `MemberInvitesMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUBS' INVITATIONS WAITING FOR ME (PLAN §3.2 step 1: "an existing account ... sees 'NK
    -- Primjer vas je povezao s članom Luka H.' and confirms"; task 10): pending, unexpired, sent to
    -- my VERIFIED e-mail, of a club that is active. Only what I need to decide: the club, the
    -- member as 'Luka H.' (the full name and the birth date are the record's, shown once I am
    -- tied), what the club thinks I am, and -- for a record nobody claimed -- MatchPersonID: a
    -- child I am already a guardian of with that name and birth date ("is it the same child?").
    -- Sets: received.
    SELECT 'received' AS _set, i.`InviteID`, c.`ShortName` AS `ClubName`, TRIM(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', LEFT(m.`Surname`, 1), '.')))) AS `MemberName`, i.`Relation`,
        IF(i.`Relation` = 'self', 1, 0) AS `IsSelf`, i.`ExpiresAt`,
        IF(i.`Relation` = 'self' OR m.`PersonID` IS NOT NULL, NULL, (SELECT p.`PersonID` FROM `Guardians` g INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
            WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
              AND p.`Name` = m.`Name` AND p.`Surname` = m.`Surname` AND (m.`BirthDate` IS NULL OR p.`BirthDate` <=> m.`BirthDate`)
              AND NOT EXISTS (SELECT 1 FROM `ClubMembers` o WHERE o.`ClubID` = m.`ClubID` AND o.`PersonID` = p.`PersonID`)
            ORDER BY p.`PersonID` LIMIT 1)) AS `MatchPersonID`
        FROM `MemberInvites` i
        INNER JOIN `Users` me ON me.`UserID` = _UserID AND me.`Activity` = 1 AND me.`DeletedAt` IS NULL
        INNER JOIN `Clubs` c ON c.`ClubID` = i.`ClubID` AND c.`Status` = 'active'
        INNER JOIN `ClubMembers` m ON m.`MemberID` = i.`MemberID` AND m.`LeftDate` IS NULL
        WHERE i.`Email` = LOWER(me.`Email`) AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW()
        ORDER BY i.`InviteID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
