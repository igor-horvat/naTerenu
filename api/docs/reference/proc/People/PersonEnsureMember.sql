USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonEnsureMember`;
DELIMITER $$
CREATE PROCEDURE `PersonEnsureMember`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. A member of the family is a person in its list too: called by every proc
    -- that adds a HouseholdMembers row (HouseholdCreate, HouseholdInviteAccept,
    -- HouseholdJoinRequestDecide), inside their work. Somebody who left and comes back
    -- gets their old row back -- birthday, classes and all.
    --
    -- A helper: no exit code, no result set.
    DECLARE myname VARCHAR(100) DEFAULT '';

    SELECT LEFT(IFNULL(NULLIF(TRIM(hm.`DisplayName`), ''),
                       TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, '')))), 100)
        INTO myname
        FROM `HouseholdMembers` hm
        INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
        LIMIT 1;

    INSERT INTO `People` (`HouseholdID`, `UserID`, `Name`, `Circle`, `CreatedByUserID`)
        VALUES (_HouseholdID, _UserID, myname, 'family', _UserID) AS new
        ON DUPLICATE KEY UPDATE `IsDeleted` = 0, `Name` = new.`Name`;
END $$
DELIMITER ;
