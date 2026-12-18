USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdJoinRequestDecide`;
DELIMITER $$
CREATE PROCEDURE `HouseholdJoinRequestDecide`(
    IN _JoinRequestID INT UNSIGNED,
    IN _UserID        INT UNSIGNED,
    IN _Approve       TINYINT UNSIGNED,
    -- The role the new member gets: 1 adult, 2 child. Never 0 (owner).
    IN _Role          TINYINT UNSIGNED
)
MyProc:BEGIN
    -- An adult of the family approves or declines a join request. Approval re-checks
    -- the owner's MaxMembers (the family may have filled up since), adds the member and
    -- makes the family their active one -- as accepting an invitation does.
    -- Codes: 103013 no such pending request, 103001 not a member, 103012 a child,
    -- 103003 family full, 103014 bad role, 103010 rolled back.
    DECLARE myhousehold INT UNSIGNED DEFAULT 0;
    DECLARE myasker     INT UNSIGNED DEFAULT 0;
    DECLARE myrole      INT DEFAULT -1;
    DECLARE myowner     INT UNSIGNED DEFAULT 0;
    DECLARE myplan      TINYINT UNSIGNED DEFAULT 1;
    DECLARE mymax       INT DEFAULT NULL;
    DECLARE mycount     INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SELECT 103010 AS exit_code;
    END;

    SELECT r.`HouseholdID`, r.`UserID` INTO myhousehold, myasker
        FROM `HouseholdJoinRequests` r
        WHERE r.`JoinRequestID` = _JoinRequestID AND r.`Status` = 'pending' LIMIT 1;
    IF myhousehold = 0 THEN
        SELECT 103013 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = myhousehold AND hm.`UserID` = _UserID LIMIT 1;
    IF myrole < 0 THEN
        SELECT 103001 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole = 2 THEN
        SELECT 103012 AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_Approve, 0) = 0 THEN
        UPDATE `HouseholdJoinRequests` SET `Status` = 'declined', `DecidedByUserID` = _UserID, `DecidedAt` = NOW()
            WHERE `JoinRequestID` = _JoinRequestID;
        SELECT _JoinRequestID AS `JoinRequestID`, 'declined' AS `Status`;
        SELECT 0 AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _Role NOT IN (1, 2) THEN
        SELECT 103014 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT `OwnerUserID` INTO myowner FROM `Households` WHERE `HouseholdID` = myhousehold LIMIT 1;
    CALL `UserEffectivePlanIDGet`(myowner, myplan);
    SELECT `MaxMembers` INTO mymax FROM `Plans` WHERE `PlanID` = myplan LIMIT 1;
    SELECT COUNT(*) INTO mycount FROM `HouseholdMembers` WHERE `HouseholdID` = myhousehold;
    IF mymax IS NOT NULL AND mycount >= mymax THEN
        SELECT 103003 AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    INSERT IGNORE INTO `HouseholdMembers` (`HouseholdID`, `UserID`, `Role`, `Colour`)
        VALUES (myhousehold, myasker, _Role,
                ELT(1 + (mycount MOD 6), '#4F86F7', '#E8734A', '#43A047', '#8E44AD', '#D81B60', '#00897B'));
    -- DB 36: a member is a person in the family's list too.
    CALL `PersonEnsureMember`(myhousehold, myasker);
    UPDATE `HouseholdJoinRequests` SET `Status` = 'approved', `DecidedByUserID` = _UserID, `DecidedAt` = NOW()
        WHERE `JoinRequestID` = _JoinRequestID;
    INSERT IGNORE INTO `UserSettings` (`UserID`) VALUES (myasker);
    UPDATE `UserSettings` SET `ActiveHouseholdID` = myhousehold WHERE `UserID` = myasker;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT myasker, _UserID, 'household_joined', myhousehold, LEFT(`Name`, 255) FROM `Households` WHERE `HouseholdID` = myhousehold;
    COMMIT;

    SELECT _JoinRequestID AS `JoinRequestID`, 'approved' AS `Status`, myhousehold AS `HouseholdID`, myasker AS `UserID`,
           (SELECT `Name` FROM `Households` WHERE `HouseholdID` = myhousehold) AS `HouseholdName`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
