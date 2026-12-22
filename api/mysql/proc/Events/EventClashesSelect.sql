USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventClashesSelect`;
DELIMITER $$
CREATE PROCEDURE `EventClashesSelect`(
    IN _EventID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLASH WARNING (PLAN §4.7 step 4; task 16): after an event was saved, its occurrences from today (or its first day)
    -- for at most 120 days that overlap another event's at THE SAME PLACE -- the same place of the club's list, or the same
    -- typed text (folded) when neither has one; no place is never the same place; touching ends are no clash; cancelled
    -- occurrences never clash. IT WARNS AND NEVER BLOCKS: the event is saved, the answer carries this set and the screens
    -- show it. calendarRules.ts findClashes is its twin. Internal; selects 'clashes' (at most 50 rows).
    -- Task 70: then 'bookingClashes' -- the members' bookings under the event's occurrences at a court (PLAN §4.18 step 3,
    -- CourtBookingClashesSelect): the board may cancel them with a reason.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfirst, mylast, myfrom, myto, mytoday DATE;
    SELECT e.`ClubID`, DATE(e.`StartLocal`), IF(e.`RepeatDays` = 0, DATE(e.`EndLocal`), e.`RepeatUntil`)
        INTO myclub, myfirst, mylast
        FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL AND e.`CancelledAt` IS NULL LIMIT 1;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    SET myfrom = GREATEST(IFNULL(myfirst, mytoday), mytoday);
    SET myto = LEAST(IFNULL(mylast, myfrom - INTERVAL 1 DAY), myfrom + INTERVAL 120 DAY);
    CALL `EventOccurrencesFill`(myclub, 0, myfrom, IF(myclub = 0 OR myto < myfrom, NULL, myto));
    DROP TEMPORARY TABLE IF EXISTS `tmpClashMine`;
    CREATE TEMPORARY TABLE `tmpClashMine` ENGINE=InnoDB AS
        SELECT * FROM `tmpEventOcc` WHERE `EventID` = _EventID AND `Cancelled` = 0;
    DELETE FROM `tmpEventOcc` WHERE `EventID` = _EventID OR `Cancelled` = 1;
    SELECT 'clashes' AS _set, a.`OccurDate`, DATE_FORMAT(a.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(a.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, IFNULL(p.`Name`, a.`PlaceText`) AS `Place`,
        b.`EventID` AS `OtherEventID`, b.`OccurDate` AS `OtherOccurDate`, DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `OtherStart`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `OtherEnd`,
        e.`Kind` AS `OtherKind`, e.`Title` AS `OtherTitle`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = b.`EventID`) AS `OtherGroups`
        FROM `tmpClashMine` a
        INNER JOIN `tmpEventOcc` b
            ON a.`StartUtc` < b.`EndUtc` AND b.`StartUtc` < a.`EndUtc`
           AND ((a.`PlaceID` IS NOT NULL AND b.`PlaceID` IS NOT NULL AND a.`PlaceID` = b.`PlaceID`)
                OR (a.`PlaceID` IS NULL AND b.`PlaceID` IS NULL AND TRIM(a.`PlaceText`) <> ''
                    AND CAST(LOWER(REGEXP_REPLACE(TRIM(a.`PlaceText`), '[[:space:]]+', ' ')) AS BINARY)
                      = CAST(LOWER(REGEXP_REPLACE(TRIM(b.`PlaceText`), '[[:space:]]+', ' ')) AS BINARY)))
        INNER JOIN `Events` e ON e.`EventID` = b.`EventID`
        LEFT JOIN `Places` p ON p.`PlaceID` = a.`PlaceID`
        ORDER BY a.`StartUtc`, b.`StartUtc`, b.`EventID`
        LIMIT 50;
    DROP TEMPORARY TABLE IF EXISTS `tmpClashSpans`;
    CREATE TEMPORARY TABLE `tmpClashSpans` ENGINE=InnoDB AS
        SELECT a.`PlaceID`, a.`StartLocal`, a.`EndLocal` FROM `tmpClashMine` a
        INNER JOIN `Places` p ON p.`PlaceID` = a.`PlaceID` AND p.`Kind` = 'court';
    CALL `CourtBookingClashesSelect`(myclub);
    DROP TEMPORARY TABLE IF EXISTS `tmpClashMine`;
END $$

DELIMITER ;
