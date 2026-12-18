USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdInviteCreate`;
DELIMITER $$
CREATE PROCEDURE `HouseholdInviteCreate`(
    IN _HouseholdID INT UNSIGNED,
    IN _ActorUserID INT UNSIGNED,
    IN _Email       VARCHAR(100),
    IN _Role        TINYINT UNSIGNED,
    IN _Token       CHAR(36),
    IN _ExpiresDays INT
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE actorrole INT DEFAULT -1;
    DECLARE ownerid   INT UNSIGNED DEFAULT 0;
    DECLARE ownerplan TINYINT UNSIGNED DEFAULT 1;
    -- 'mymaxmembers', not 'maxmembers': MySQL resolves identifiers case-insensitively,
    -- so a local named maxmembers shadows the Plans.MaxMembers column and
    -- SELECT `MaxMembers` INTO maxmembers quietly reads the variable's own NULL —
    -- which reads as "unlimited" and disables the cap. Hence the my- prefix
    -- convention every other proc in this schema already follows.
    DECLARE mymaxmembers INT DEFAULT NULL;
    DECLARE usedslots  INT DEFAULT 0;
    DECLARE alreadyin  INT DEFAULT 0;
    DECLARE newid INT UNSIGNED DEFAULT 0;

    SELECT `Role` INTO actorrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _ActorUserID LIMIT 1;
    IF actorrole < 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF actorrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- Someone who is already in the household does not get a second invitation.
    SELECT COUNT(*) INTO alreadyin
        FROM `HouseholdMembers` hm
        INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
        WHERE hm.`HouseholdID` = _HouseholdID AND u.`Email` = _Email;
    IF alreadyin > 0 THEN
        SET mycode = 103005; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- The member cap is read off the OWNER's plan — one family, one bill — and
    -- pending invites count against it, otherwise a Free household could send ten
    -- invitations and let them all land.
    SELECT `OwnerUserID` INTO ownerid FROM `Households` WHERE `HouseholdID` = _HouseholdID LIMIT 1;
    CALL `UserEffectivePlanIDGet`(ownerid, ownerplan);
    SELECT `MaxMembers` INTO mymaxmembers FROM `Plans` WHERE `PlanID` = ownerplan LIMIT 1;

    IF mymaxmembers IS NOT NULL THEN
        SELECT
            (SELECT COUNT(*) FROM `HouseholdMembers` WHERE `HouseholdID` = _HouseholdID)
          + (SELECT COUNT(*) FROM `HouseholdInvites`
                WHERE `HouseholdID` = _HouseholdID AND `Status` = 'pending' AND `ExpiresAt` > NOW())
        INTO usedslots;

        IF usedslots >= mymaxmembers THEN
            SET mycode = 103003; SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;

    -- Re-inviting the same address replaces the old pending row rather than piling
    -- up tokens that all still work.
    UPDATE `HouseholdInvites`
        SET `Status` = 'revoked'
        WHERE `HouseholdID` = _HouseholdID AND `Email` = _Email AND `Status` = 'pending';

    INSERT INTO `HouseholdInvites`
        (`HouseholdID`, `Email`, `Token`, `Role`, `InvitedBy`, `ExpiresAt`)
    VALUES
        (_HouseholdID, _Email, _Token, IFNULL(_Role, 1), _ActorUserID,
         DATE_ADD(NOW(), INTERVAL IFNULL(_ExpiresDays, 14) DAY));
    SET newid = LAST_INSERT_ID();

    SELECT
        i.`InviteID`, i.`HouseholdID`, i.`Email`, i.`Token`, i.`Role`,
        i.`Status`, i.`ExpiresAt`, i.`DateLC`,
        h.`Name` AS `HouseholdName`
    FROM `HouseholdInvites` i
    INNER JOIN `Households` h ON h.`HouseholdID` = i.`HouseholdID`
    WHERE i.`InviteID` = newid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
