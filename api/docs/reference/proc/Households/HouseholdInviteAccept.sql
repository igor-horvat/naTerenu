USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdInviteAccept`;
DELIMITER $$
CREATE PROCEDURE `HouseholdInviteAccept`(
    IN _Token  CHAR(36),
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE myhousehold INT UNSIGNED DEFAULT 0;
    DECLARE myinvite    INT UNSIGNED DEFAULT 0;
    DECLARE myrole      TINYINT UNSIGNED DEFAULT 1;
    DECLARE ownerid     INT UNSIGNED DEFAULT 0;
    DECLARE ownerplan   TINYINT UNSIGNED DEFAULT 1;
    DECLARE mymaxmembers  INT DEFAULT NULL;
    DECLARE membercount INT DEFAULT 0;
    DECLARE alreadyin   INT DEFAULT 0;

    DECLARE rollbackflag INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollbackflag = 1;

    SELECT `InviteID`, `HouseholdID`, `Role`
        INTO myinvite, myhousehold, myrole
        FROM `HouseholdInvites`
        WHERE `Token` = _Token AND `Status` = 'pending' AND `ExpiresAt` > NOW()
        LIMIT 1;

    IF myinvite = 0 THEN
        SET mycode = 103004; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    SELECT COUNT(*) INTO alreadyin FROM `HouseholdMembers`
        WHERE `HouseholdID` = myhousehold AND `UserID` = _UserID;
    IF alreadyin > 0 THEN
        -- Already in: burn the token so it cannot be replayed, and say so.
        UPDATE `HouseholdInvites` SET `Status` = 'accepted', `AcceptedBy` = _UserID
            WHERE `InviteID` = myinvite;
        SET mycode = 103005; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- Checked again here, not only at invite time: the household may have filled up,
    -- or the owner may have dropped to Free, in the days between sending and accepting.
    SELECT `OwnerUserID` INTO ownerid FROM `Households` WHERE `HouseholdID` = myhousehold LIMIT 1;
    CALL `UserEffectivePlanIDGet`(ownerid, ownerplan);
    SELECT `MaxMembers` INTO mymaxmembers FROM `Plans` WHERE `PlanID` = ownerplan LIMIT 1;

    IF mymaxmembers IS NOT NULL THEN
        SELECT COUNT(*) INTO membercount FROM `HouseholdMembers` WHERE `HouseholdID` = myhousehold;
        IF membercount >= mymaxmembers THEN
            SET mycode = 103003; SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;

    START TRANSACTION;

    INSERT INTO `HouseholdMembers` (`HouseholdID`, `UserID`, `Role`, `Colour`)
        VALUES (myhousehold, _UserID, myrole,
                ELT(1 + (membercount MOD 6), '#4F86F7', '#E8734A', '#43A047', '#8E44AD', '#D81B60', '#00897B'));
    -- DB 36: a member is a person in the family's list too.
    CALL `PersonEnsureMember`(myhousehold, _UserID);

    UPDATE `HouseholdInvites`
        SET `Status` = 'accepted', `AcceptedBy` = _UserID
        WHERE `InviteID` = myinvite;

    INSERT IGNORE INTO `UserSettings` (`UserID`) VALUES (_UserID);
    UPDATE `UserSettings` SET `ActiveHouseholdID` = myhousehold WHERE `UserID` = _UserID;

    IF rollbackflag THEN
        SET mycode = 103010;
        ROLLBACK;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT
        h.`HouseholdID`, h.`OwnerUserID`, h.`Name`, h.`InviteCode`, h.`DateLC`,
        myrole AS `MyRole`,
        (SELECT COUNT(*) FROM `HouseholdMembers` m WHERE m.`HouseholdID` = h.`HouseholdID`) AS `MemberCount`
    FROM `Households` h
    WHERE h.`HouseholdID` = myhousehold;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
