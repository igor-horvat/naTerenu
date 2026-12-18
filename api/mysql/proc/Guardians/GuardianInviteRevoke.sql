USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianInviteRevoke`;
DELIMITER $$
CREATE PROCEDURE `GuardianInviteRevoke`(
    IN _UserID   INT UNSIGNED,
    IN _InviteID INT UNSIGNED
)
MyProc:BEGIN
    -- Take a pending guardian invitation back: whoever sent it, or a GUARDIAN (level full) of
    -- one of the children it names. Anybody else: "not found" (117101).
    -- Sets: revoked { InviteID }.
    IF NOT EXISTS (SELECT 1 FROM `GuardianInvites` gi
                   WHERE gi.`InviteID` = _InviteID AND gi.`Status` = 'pending'
                     AND (gi.`InvitedByUserID` = _UserID
                          OR EXISTS (SELECT 1 FROM `GuardianInviteChildren` gc
                                     INNER JOIN `Guardians` g ON g.`ChildPersonID` = gc.`ChildPersonID`
                                     WHERE gc.`InviteID` = gi.`InviteID` AND g.`AdultUserID` = _UserID
                                       AND g.`EndedAt` IS NULL AND g.`Level` = 'full'))) THEN
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `GuardianInvites` SET `Status` = 'revoked' WHERE `InviteID` = _InviteID AND `Status` = 'pending';
    SELECT 'revoked' AS _set, _InviteID AS `InviteID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
