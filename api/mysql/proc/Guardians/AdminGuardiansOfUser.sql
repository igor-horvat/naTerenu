USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminGuardiansOfUser`;
DELIMITER $$
CREATE PROCEDURE `AdminGuardiansOfUser`(
    IN _AdminUserID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- Our admin's view of one account's links (the console's user page; the API audits the
    -- read): the children the account is tied to, and each child's other adults, so a written
    -- request to remove a guardian can be carried out (AdminGuardianRemove).
    -- Codes: 115203 not our admin.
    -- Sets: links (GuardianID, PersonID, ChildName, BirthDate, AdultUserID, AdultName, Relation,
    --       Level, CreatedAt).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'links' AS _set, g.`GuardianID`, p.`PersonID`, TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)) AS `ChildName`,
        p.`BirthDate`, g.`AdultUserID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `AdultName`,
        g.`Relation`, g.`Level`, g.`CreatedAt`
        FROM `Guardians` mine
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = mine.`ChildPersonID` AND g.`EndedAt` IS NULL
        INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID`
        WHERE mine.`AdultUserID` = _UserID AND mine.`EndedAt` IS NULL
        ORDER BY p.`PersonID`, g.`Level` = 'helper', g.`GuardianID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
