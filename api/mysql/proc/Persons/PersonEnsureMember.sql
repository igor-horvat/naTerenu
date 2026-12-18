USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonEnsureMember`;
DELIMITER $$
CREATE PROCEDURE `PersonEnsureMember`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- EVERY ACCOUNT HAS ITS OWN PERSON (PLAN §6; ported from weAndMe: PersonEnsureMember without the
    -- household). Called, inside their transaction, by every proc that makes a Users row
    -- (UserSignUp, InviteSignUp) -- a new way to create an account must call it too -- and by
    -- the readers (PersonsMine), so an account from a seed heals itself. Does nothing when the
    -- account already has a person (also one it took over at 16: GuardianInvites 'own_account').
    -- Internal: selects nothing, no transaction of its own.
    IF IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `Persons` (`UserID`, `Name`, `Surname`, `CreatedByUserID`)
        SELECT u.`UserID`, LEFT(TRIM(IFNULL(u.`Name`, '')), 50), LEFT(TRIM(IFNULL(u.`Surname`, '')), 50), u.`UserID`
        FROM `Users` u
        WHERE u.`UserID` = _UserID AND u.`DeletedAt` IS NULL;
END $$

DELIMITER ;
