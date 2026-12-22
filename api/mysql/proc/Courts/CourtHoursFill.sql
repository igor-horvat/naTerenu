USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtHoursFill`;
DELIMITER $$
CREATE PROCEDURE `CourtHoursFill`(
    IN _ClubID INT UNSIGNED,
    IN _Day    DATE                 -- Zagreb's day
)
MyProc:BEGIN
    -- INTERNAL (task 70, PLAN §4.18 step 1): EVERY ACTIVE COURT OF THE CLUB AND ITS HOURS ON ONE DAY, into tmpCourtHours (PlaceID,
    -- PeriodID, PeriodName, OpensAt, ClosesAt; OpensAt NULL = closed that day). THE ONE PLACE the periods are read -- the booking's
    -- check, the day's sheet and the console all ask it (bookingRules.ts courtHoursOn is the twin; courts.db.spec.ts runs both):
    -- the court's OWN periods covering the day first, else the club's (PlaceID NULL); of several, the one that started latest,
    -- then the newer row. No period, or no hours for that weekday in it (WEEKDAY(): 0 Monday), is closed. Selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtHours`;
    CREATE TEMPORARY TABLE `tmpCourtHours` (
        `PlaceID`    int(11) UNSIGNED NOT NULL,
        `PeriodID`   int(11) UNSIGNED NULL DEFAULT NULL,
        `PeriodName` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `OpensAt`    time NULL DEFAULT NULL,
        `ClosesAt`   time NULL DEFAULT NULL,
        PRIMARY KEY (`PlaceID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF _Day IS NULL THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `tmpCourtHours` (`PlaceID`, `PeriodID`)
        SELECT p.`PlaceID`,
            (SELECT cp.`PeriodID` FROM `CourtPeriods` cp
                WHERE cp.`ClubID` = _ClubID AND (cp.`PlaceID` = p.`PlaceID` OR cp.`PlaceID` IS NULL)
                  AND _Day BETWEEN cp.`FromDate` AND cp.`ToDate`
                ORDER BY (cp.`PlaceID` IS NOT NULL) DESC, cp.`FromDate` DESC, cp.`PeriodID` DESC LIMIT 1)
        FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Kind` = 'court' AND p.`Active` = 1;
    UPDATE `tmpCourtHours` t
        LEFT JOIN `CourtPeriods` cp ON cp.`PeriodID` = t.`PeriodID`
        LEFT JOIN `CourtHours` h ON h.`PeriodID` = t.`PeriodID` AND h.`Weekday` = WEEKDAY(_Day)
        SET t.`PeriodName` = IFNULL(cp.`Name`, ''), t.`OpensAt` = h.`OpensAt`, t.`ClosesAt` = h.`ClosesAt`;
END $$

DELIMITER ;
