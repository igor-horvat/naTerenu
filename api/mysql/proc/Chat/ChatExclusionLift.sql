USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatExclusionLift`;
DELIMITER $$
CREATE PROCEDURE `ChatExclusionLift`(
    IN _ClubID   INT UNSIGNED,
    IN _UserID   INT UNSIGNED,
    IN _ByUserID INT UNSIGNED
)
MyProc:BEGIN
    -- FOR TASK 21: a child-work ban lifted -- the open ChatExclusions row is closed (kept), and ChatRosterSync puts the person
    -- back where their roles put them. Internal, as ChatRemoveFromMinors.
    UPDATE `ChatExclusions` SET `LiftedAt` = NOW(), `LiftedByUserID` = NULLIF(_ByUserID, 0)
        WHERE `ClubID` = _ClubID AND `UserID` = _UserID AND `LiftedAt` IS NULL;
    CALL `ChatRosterSync`(_ClubID);
END $$

DELIMITER ;
