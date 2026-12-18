USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonAccountSync`;
DELIMITER $$
CREATE PROCEDURE `PersonAccountSync`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- The account's person follows the account's name (ported from weAndMe: PersonAccountSync /
    -- PersonMemberNameSync in one): called by every proc that renames a user
    -- (UserUpdateProfile). The other way round a person never writes into Users.
    -- Internal: selects nothing.
    UPDATE `Persons` p INNER JOIN `Users` u ON u.`UserID` = p.`UserID`
        SET p.`Name` = LEFT(TRIM(IFNULL(u.`Name`, '')), 50), p.`Surname` = LEFT(TRIM(IFNULL(u.`Surname`, '')), 50)
        WHERE p.`UserID` = _UserID AND u.`DeletedAt` IS NULL;
END $$

DELIMITER ;
