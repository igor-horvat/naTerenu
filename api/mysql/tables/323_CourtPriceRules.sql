USE `naTerenu`;

-- A COURT PRICE RULE (task 71; PLAN §4.18 step 11, §6 `PriceRule`): what an hour of a court costs, by the court, the weekday,
-- the time of day and a period of the year. Written by ClubCourtPriceRuleSave / ClubCourtPriceRuleDelete (the president or the
-- treasurer, the console's Tereni › Cijene). No person: the rule is the club's price list.
--   PlaceID NULL     the rule of EVERY court of the club; PlaceID set: ONE court's own, which WINS over the club's in the time it
--                    covers (as the opening hours of task 70: a court's own period over the club's)
--   Days             the weekdays' bits, Monday = bit 0 ... Sunday = bit 6 (MySQL's WEEKDAY(), the calendar's RepeatDays); 127 = every day
--   FromTime ToTime  the time window on Zagreb's wall clock, [FromTime, ToTime), ToTime at the latest 24:00
--   FromDate ToDate  the period (Ljeto, Zima: dates with their year), both NULL = all year, one NULL = open on that side
--   MemberCents      the member's price PER HOUR (0 = free for members)
--   GuestCents       the price per hour WHEN A GUEST PLAYS (a guest among the players, or a booking for somebody who is not a member)
--   LightsCents      the lights' surcharge per hour, added ON A COURT WITH LIGHTS (Places.Lights) in the rule's time (0 = none)
-- THE RULES OF ONE SCOPE NEVER OVERLAP (ClubCourtPriceRuleSave refuses 118078; courtPriceRules.ts priceRuleClash is the twin):
-- two rules of every court, or two of one court, that share a weekday, a minute of the day and a day of the year.
-- THE PRICE IS WORKED OUT IN ONE PLACE: CourtPriceFill (courtPriceRules.ts courtPrice and the library's twin), and frozen on the
-- booking when it is made (Bookings.PriceCents): changing a rule changes no booking. A time no rule covers is free.
CREATE TABLE IF NOT EXISTS `CourtPriceRules` (
    `RuleID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`       int(11) UNSIGNED NOT NULL,
    `PlaceID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `Label`        varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Days`         tinyint(3) UNSIGNED NOT NULL DEFAULT '127',
    `FromTime`     time NOT NULL,
    `ToTime`       time NOT NULL,
    `FromDate`     date NULL DEFAULT NULL,
    `ToDate`       date NULL DEFAULT NULL,
    `MemberCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `GuestCents`   int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LightsCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`       timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`RuleID`),
    KEY `IX_CourtPriceRules_Club` (`ClubID`, `PlaceID`),
    KEY `IX_CourtPriceRules_Place` (`PlaceID`),
    CONSTRAINT `FK_CourtPriceRules_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtPriceRules_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
