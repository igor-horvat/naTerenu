USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingsMine`;
DELIMITER $$
CREATE PROCEDURE `BookingsMine`(
    IN _UserID INT UNSIGNED,
    IN _From   DATE,                -- Zagreb's days, inclusive, at most 100 days
    IN _To     DATE
)
MyProc:BEGIN
    -- MY BOOKINGS (PLAN §4.18 step 6; task 70): Raspored beside the events and Početna's tile -- every club. A booking is mine
    -- when I booked it, or it is for a member I act for (own, full, or helper: pratnja sees the child's bookings in the
    -- schedule and cannot cancel them). Cancelled ones too, with their state. No other member's data.
    -- Codes: 117711 the days (as EventsMine).
    -- Sets: bookings.
    DECLARE mynow DATETIME;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 100 THEN
        SELECT 117711 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    CALL `BookingMyMembersFill`(_UserID, 0);
    SELECT 'bookings' AS _set, b.`BookingID`, b.`ClubID`, c.`ShortName` AS `ClubName`, b.`PlaceID`, p.`Name` AS `Court`,
            DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d') AS `Day`,
            DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
            DATE_FORMAT(b.`StartUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `StartUtc`, DATE_FORMAT(b.`EndUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `EndUtc`,
            b.`ForMemberID`, IFNULL(fm.`PersonID`, 0) AS `PersonID`, b.`ForName`, IF(b.`BookedByUserID` = _UserID, 1, 0) AS `BookedByMe`,
            IFNULL(tm.`Level`, '') AS `Level`,
            b.`Status`, b.`CancelReason`,
            DATE_FORMAT(b.`StartLocal` - INTERVAL IFNULL(r.`CancelHours`, 24) HOUR, '%Y-%m-%d %H:%i') AS `CancelUntil`,
            IF(b.`Status` = 'booked' AND b.`StartLocal` - INTERVAL IFNULL(r.`CancelHours`, 24) HOUR > mynow
               AND (b.`BookedByUserID` = _UserID OR tm.`Level` IN ('own', 'full')), 1, 0) AS `CanCancel`
        FROM `Bookings` b
        INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID`
        LEFT JOIN `CourtRules` r ON r.`ClubID` = b.`ClubID`
        LEFT JOIN `tmpBookMine` tm ON tm.`MemberID` = b.`ForMemberID`
        LEFT JOIN `ClubMembers` fm ON fm.`MemberID` = b.`ForMemberID`
        WHERE (b.`BookedByUserID` = _UserID OR tm.`MemberID` IS NOT NULL)
          AND b.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND b.`EndLocal` > TIMESTAMP(_From)
        ORDER BY b.`StartLocal`, b.`BookingID`
        LIMIT 500;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
