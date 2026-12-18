USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonsMine`;
DELIMITER $$
CREATE PROCEDURE `PersonsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- "Moja djeca" and "Ja" (PLAN §2.3, §4.1 step 5): the caller's own person and the children
    -- the caller is tied to, in all clubs, with the caller's relation and level for each.
    -- Sets: me (one row), children (0..n; Adults = how many active adults the child has,
    --       HasAccount = the child has an own account, Age in full years or NULL).
    CALL `PersonEnsureMember`(_UserID);
    SELECT 'me' AS _set, p.`PersonID`, p.`Name`, p.`Surname`, p.`BirthDate`, p.`Sex`,
        IF(p.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
        -- the rule at 18 (task 10): do my guardians stay, and how many adults are tied to me
        p.`KeepGuardians`, (SELECT COUNT(*) FROM `Guardians` o WHERE o.`ChildPersonID` = p.`PersonID` AND o.`EndedAt` IS NULL) AS `Adults`
        FROM `Persons` p WHERE p.`UserID` = _UserID;
    SELECT 'children' AS _set, p.`PersonID`, p.`Name`, p.`Surname`, p.`BirthDate`, p.`Sex`,
        TIMESTAMPDIFF(YEAR, p.`BirthDate`, CURDATE()) AS `Age`,
        IF(p.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
        IF(p.`UserID` IS NULL, 0, 1) AS `HasAccount`,
        g.`GuardianID`, g.`Relation`, g.`Level`,
        (SELECT COUNT(*) FROM `Guardians` o WHERE o.`ChildPersonID` = p.`PersonID` AND o.`EndedAt` IS NULL) AS `Adults`
        FROM `Guardians` g
        INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
        WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
        ORDER BY p.`BirthDate` IS NULL, p.`BirthDate`, p.`Name`, p.`PersonID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
