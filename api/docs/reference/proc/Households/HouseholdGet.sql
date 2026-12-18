USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdGet`;
DELIMITER $$
CREATE PROCEDURE `HouseholdGet`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole INT DEFAULT -1;

    -- The authorisation read. Every later phase (birthdays, bills, todos, calendar)
    -- calls this first and works from the role it returns; no endpoint may trust a
    -- HouseholdID that arrived in a request body.
    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
        LIMIT 1;

    IF myrole < 0 THEN
        -- Deliberately the same code whether the household does not exist or the
        -- caller simply is not in it: telling them apart leaks which IDs are real.
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT
        h.`HouseholdID`, h.`OwnerUserID`, h.`Name`, h.`InviteCode`, h.`DateLC`,
        myrole AS `MyRole`,
        (SELECT COUNT(*) FROM `HouseholdMembers` m WHERE m.`HouseholdID` = h.`HouseholdID`) AS `MemberCount`
    FROM `Households` h
    WHERE h.`HouseholdID` = _HouseholdID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
