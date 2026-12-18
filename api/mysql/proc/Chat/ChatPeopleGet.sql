USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatPeopleGet`;
DELIMITER $$
CREATE PROCEDURE `ChatPeopleGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- WHOM I MAY START A CONVERSATION WITH IN A CLUB ("Nova poruka", "Novi razgovor"; task 18). NAMES AND WHY, NEVER A
    -- CONTACT (rule 5). The caller must have standing in the club's chat (117837, a 403).
    --   staff see: the other staff, the players with an account (Minor 1 for a 16-17-year-old: the app offers "Poruka
    --              igraču i roditeljima" -- a private chat is refused by the API anyway, rule 1), the full guardians of the
    --              club's members
    --   a parent / an adult player sees: the staff; a parent also the parents of their children's groups while the club
    --              allows parent <-> parent chats (Clubs.ParentChats)
    -- The list only offers: ChatDirectCheck and ChatPickCheck decide again on the tap.
    -- Sets: me { Staff, Board, Player, Parent, Minor, ParentChats }, people [{ UserID, Name, Standing, Roles, Minor, MemberID,
    -- Children, Groups }].
    DECLARE mys, myb, myq, myp, mym TINYINT UNSIGNED DEFAULT 0;
    DECLARE myparentchats TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ChatStandingGet`(_ClubID, _UserID, mys, myb, myq, myp, mym);
    IF (mys + myq + myp) = 0 THEN
        SELECT 117837 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`ParentChats` INTO myparentchats FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPeople;
    CREATE TEMPORARY TABLE tmpChatPeople (
        `UserID`   INT UNSIGNED NOT NULL PRIMARY KEY,
        `Standing` VARCHAR(10) NOT NULL,
        `MemberID` INT UNSIGNED NULL
    ) ENGINE=MEMORY;
    -- the staff (everybody sees them)
    INSERT IGNORE INTO tmpChatPeople (`UserID`, `Standing`)
        SELECT DISTINCT r.`UserID`, 'staff' FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1;
    IF mys = 1 THEN
        INSERT IGNORE INTO tmpChatPeople (`UserID`, `Standing`, `MemberID`)
            SELECT p.`UserID`, 'player', MIN(m.`MemberID`) FROM `ClubMembers` m
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
            INNER JOIN `Users` u ON u.`UserID` = p.`UserID` AND u.`DeletedAt` IS NULL
            WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
              AND m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= CURDATE() - INTERVAL 16 YEAR
            GROUP BY p.`UserID`;
        INSERT IGNORE INTO tmpChatPeople (`UserID`, `Standing`)
            SELECT DISTINCT gd.`AdultUserID`, 'parent' FROM `ClubMembers` m
            INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = m.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
            INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
            WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    ELSEIF myp = 1 AND IFNULL(myparentchats, 0) = 1 THEN
        INSERT IGNORE INTO tmpChatPeople (`UserID`, `Standing`)
            SELECT DISTINCT gb.`AdultUserID`, 'parent'
            FROM `Guardians` ga
            INNER JOIN `ClubMembers` ma ON ma.`PersonID` = ga.`ChildPersonID` AND ma.`ClubID` = _ClubID AND (ma.`LeftDate` IS NULL OR ma.`LeftDate` > CURDATE())
            INNER JOIN `MemberGroups` mga ON mga.`MemberID` = ma.`MemberID` AND mga.`ToDate` IS NULL
            INNER JOIN `ClubGroups` g ON g.`GroupID` = mga.`GroupID` AND g.`Active` = 1
            INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
            INNER JOIN `MemberGroups` mgb ON mgb.`GroupID` = mga.`GroupID` AND mgb.`ToDate` IS NULL
            INNER JOIN `ClubMembers` mb ON mb.`MemberID` = mgb.`MemberID` AND (mb.`LeftDate` IS NULL OR mb.`LeftDate` > CURDATE())
            INNER JOIN `Guardians` gb ON gb.`ChildPersonID` = mb.`PersonID` AND gb.`EndedAt` IS NULL AND gb.`Level` = 'full'
            INNER JOIN `Users` u ON u.`UserID` = gb.`AdultUserID` AND u.`DeletedAt` IS NULL
            WHERE ga.`AdultUserID` = _UserID AND ga.`EndedAt` IS NULL AND ga.`Level` = 'full';
    END IF;
    DELETE FROM tmpChatPeople WHERE `UserID` = _UserID;
    SELECT 'me' AS _set, mys AS `Staff`, myb AS `Board`, myq AS `Player`, myp AS `Parent`, mym AS `Minor`, IFNULL(myparentchats, 0) AS `ParentChats`;
    SELECT 'people' AS _set, t.`UserID`, LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) AS `Name`, t.`Standing`,
        (SELECT GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role`) FROM `ClubRoles` r
          WHERE r.`ClubID` = _ClubID AND r.`UserID` = t.`UserID` AND r.`Active` = 1) AS `Roles`,
        IF(EXISTS (SELECT 1 FROM `Persons` pp WHERE pp.`UserID` = t.`UserID`
                    AND (pp.`BirthDate` > CURDATE() - INTERVAL 18 YEAR
                         OR EXISTS (SELECT 1 FROM `ClubMembers` mm WHERE mm.`PersonID` = pp.`PersonID` AND mm.`BirthDate` > CURDATE() - INTERVAL 18 YEAR))), 1, 0) AS `Minor`,
        t.`MemberID`,
        (SELECT GROUP_CONCAT(DISTINCT km.`Name` ORDER BY km.`Name` SEPARATOR ', ') FROM `Guardians` kg
           INNER JOIN `ClubMembers` km ON km.`PersonID` = kg.`ChildPersonID` AND km.`ClubID` = _ClubID AND (km.`LeftDate` IS NULL OR km.`LeftDate` > CURDATE())
          WHERE kg.`AdultUserID` = t.`UserID` AND kg.`EndedAt` IS NULL AND kg.`Level` = 'full') AS `Children`,
        (SELECT GROUP_CONCAT(DISTINCT g2.`Name` ORDER BY g2.`Name` SEPARATOR ', ') FROM `ClubMembers` m2
           INNER JOIN `Persons` p2 ON p2.`PersonID` = m2.`PersonID` AND p2.`UserID` = t.`UserID`
           INNER JOIN `MemberGroups` mg2 ON mg2.`MemberID` = m2.`MemberID` AND mg2.`ToDate` IS NULL
           INNER JOIN `ClubGroups` g2 ON g2.`GroupID` = mg2.`GroupID`
          WHERE m2.`ClubID` = _ClubID) AS `Groups`
    FROM tmpChatPeople t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
    ORDER BY FIELD(t.`Standing`, 'staff', 'player', 'parent'), u.`Surname`, u.`Name`;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPeople;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
