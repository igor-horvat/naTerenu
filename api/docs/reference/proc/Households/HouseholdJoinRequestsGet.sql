USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdJoinRequestsGet`;
DELIMITER $$
CREATE PROCEDURE `HouseholdJoinRequestsGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    -- The family's pending join requests, for its adults (a child: 103002-style refusal
    -- is 103012). Oldest first.
    DECLARE myrole INT DEFAULT -1;
    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID LIMIT 1;
    IF myrole < 0 THEN
        SELECT 103001 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole = 2 THEN
        SELECT 103012 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT r.`JoinRequestID`, r.`UserID`, r.`CreatedAt`,
           TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, ''))) AS `Name`, u.`Email`
        FROM `HouseholdJoinRequests` r
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE r.`HouseholdID` = _HouseholdID AND r.`Status` = 'pending'
        ORDER BY r.`CreatedAt`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
