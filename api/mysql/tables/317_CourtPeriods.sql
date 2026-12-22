USE `naTerenu`;

-- THE COURTS' OPENING HOURS, IN PERIODS (task 70; PLAN §4.18 step 1, §6 `CourtHours`): a summer and a winter season, the
-- weeks a balloon stands over the courts. A period is a span of Zagreb's days with its hours per weekday (CourtHours).
--   PlaceID NULL   the club's hours: every court of the club
--   PlaceID set    ONE court's own hours for those days (an override: the court under the balloon, a court closed for the
--                  winter): it wins over the club's on the days it covers
-- THE RULE (CourtHoursFill, bookingRules.ts courtHoursOn is its twin): for a court on a day, its own periods covering the day
-- first, else the club's; of several, the one that STARTED LATEST (then the newer row) -- so a short period inside a long
-- one wins on its days. No period, or no hours for that weekday in it = closed. Written by ClubCourtPeriodSave /
-- ClubCourtPeriodDelete (the president or the secretary, the console's Tereni). No person.
CREATE TABLE IF NOT EXISTS `CourtPeriods` (
    `PeriodID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `PlaceID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FromDate`   date NOT NULL,
    `ToDate`     date NOT NULL,
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PeriodID`),
    KEY `IX_CourtPeriods_Club` (`ClubID`, `FromDate`, `ToDate`),
    KEY `IX_CourtPeriods_Place` (`PlaceID`),
    CONSTRAINT `FK_CourtPeriods_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtPeriods_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
