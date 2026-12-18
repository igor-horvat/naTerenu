USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdInviteRevoke`;
DELIMITER $$
CREATE PROCEDURE `HouseholdInviteRevoke`(
    IN _InviteID    INT UNSIGNED,
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE myhousehold INT UNSIGNED DEFAULT 0;
    DECLARE actorrole INT DEFAULT -1;

    SELECT `HouseholdID` INTO myhousehold FROM `HouseholdInvites`
        WHERE `InviteID` = _InviteID AND `Status` = 'pending' LIMIT 1;
    IF myhousehold = 0 THEN
        SET mycode = 103004; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    SELECT `Role` INTO actorrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = myhousehold AND `UserID` = _ActorUserID LIMIT 1;
    IF actorrole < 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF actorrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    UPDATE `HouseholdInvites` SET `Status` = 'revoked' WHERE `InviteID` = _InviteID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
