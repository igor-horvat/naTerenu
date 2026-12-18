USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdJoinByCode`;
DELIMITER $$
CREATE PROCEDURE `HouseholdJoinByCode`(
    IN _UserID INT UNSIGNED,
    IN _Code   VARCHAR(16)
)
MyProc:BEGIN
    -- "Join with a code" (DB 23). The code only ASKS: it opens a join request that an
    -- adult of the family approves (HouseholdJoinRequestDecide), because the code is
    -- shown to every member and said out loud. Asking again re-opens a declined one.
    -- The API throttles wrong codes per account. Codes: 103011 no such code,
    -- 103005 already a member, 103003 family full (owner's plan).
    DECLARE myhousehold INT UNSIGNED DEFAULT 0;
    DECLARE myowner     INT UNSIGNED DEFAULT 0;
    DECLARE myname      VARCHAR(60) DEFAULT '';
    DECLARE myplan      TINYINT UNSIGNED DEFAULT 1;
    DECLARE mymax       INT DEFAULT NULL;
    DECLARE mycount     INT DEFAULT 0;
    DECLARE myreq       INT UNSIGNED DEFAULT 0;
    DECLARE myasker     VARCHAR(120) DEFAULT '';

    SELECT h.`HouseholdID`, h.`OwnerUserID`, h.`Name` INTO myhousehold, myowner, myname
        FROM `Households` h
        WHERE h.`InviteCode` = UPPER(TRIM(_Code)) AND h.`IsDeleted` = 0
        LIMIT 1;
    IF myhousehold = 0 THEN
        SELECT 103011 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `HouseholdMembers` WHERE `HouseholdID` = myhousehold AND `UserID` = _UserID) THEN
        SELECT 103005 AS exit_code;
        LEAVE MyProc;
    END IF;
    CALL `UserEffectivePlanIDGet`(myowner, myplan);
    SELECT `MaxMembers` INTO mymax FROM `Plans` WHERE `PlanID` = myplan LIMIT 1;
    SELECT COUNT(*) INTO mycount FROM `HouseholdMembers` WHERE `HouseholdID` = myhousehold;
    IF mymax IS NOT NULL AND mycount >= mymax THEN
        SELECT 103003 AS exit_code;
        LEAVE MyProc;
    END IF;

    INSERT INTO `HouseholdJoinRequests` (`HouseholdID`, `UserID`, `Status`)
        VALUES (myhousehold, _UserID, 'pending')
        ON DUPLICATE KEY UPDATE
            `Status` = IF(`Status` = 'approved', `Status`, 'pending'),
            `DecidedByUserID` = IF(`Status` = 'approved', `DecidedByUserID`, NULL),
            `DecidedAt` = IF(`Status` = 'approved', `DecidedAt`, NULL),
            `CreatedAt` = IF(`Status` = 'approved', `CreatedAt`, NOW());
    SELECT `JoinRequestID` INTO myreq FROM `HouseholdJoinRequests`
        WHERE `HouseholdID` = myhousehold AND `UserID` = _UserID;

    -- Every adult of that family gets an alert (message = who is asking).
    SELECT TRIM(CONCAT(IFNULL(`Name`, ''), ' ', IFNULL(`Surname`, ''))) INTO myasker FROM `Users` WHERE `UserID` = _UserID;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT hm.`UserID`, _UserID, 'household_join_request', myreq, LEFT(IF(myasker = '', '?', myasker), 255)
        FROM `HouseholdMembers` hm
        WHERE hm.`HouseholdID` = myhousehold AND hm.`Role` IN (0, 1);

    SELECT myreq AS `JoinRequestID`, myhousehold AS `HouseholdID`, myname AS `HouseholdName`, 'pending' AS `Status`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
