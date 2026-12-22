USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtBookingClashesSelect`;
DELIMITER $$
CREATE PROCEDURE `CourtBookingClashesSelect`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 70, PLAN §4.18 step 3): THE BOOKINGS UNDER WHAT WAS JUST SAVED -- a club event at a court or the board's
    -- block. The caller fills tmpClashSpans (PlaceID: NULL = every court of the club, StartLocal, EndLocal); this selects
    -- 'bookingClashes': the club's bookings still 'booked' and not over that overlap one of them, with the names (the callers
    -- are staff: EventClashesSelect after ClubEventCreate / EventUpdate, ClubCourtBlockAdd). It warns and never blocks: the
    -- board may cancel them with a reason (BookingCancel), and the bookers get an alert. At most 100 rows.
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    SELECT 'bookingClashes' AS _set, b.`BookingID`, b.`PlaceID`, p.`Name` AS `Court`,
            DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
            b.`ForName`, b.`BookedByName`, b.`Source`
        FROM `Bookings` b
        INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        WHERE b.`ClubID` = _ClubID AND b.`Status` = 'booked' AND b.`EndLocal` > mynow
          AND EXISTS (SELECT 1 FROM `tmpClashSpans` s
                      WHERE (s.`PlaceID` IS NULL OR s.`PlaceID` = b.`PlaceID`) AND s.`StartLocal` < b.`EndLocal` AND s.`EndLocal` > b.`StartLocal`)
        ORDER BY b.`StartLocal`, p.`Name`
        LIMIT 100;
    DROP TEMPORARY TABLE IF EXISTS `tmpClashSpans`;
END $$

DELIMITER ;
