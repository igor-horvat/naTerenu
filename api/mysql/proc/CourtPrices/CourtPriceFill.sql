USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtPriceFill`;
DELIMITER $$
CREATE PROCEDURE `CourtPriceFill`(
    IN  _ClubID   INT UNSIGNED,
    IN  _PlaceID  INT UNSIGNED,
    IN  _Day      DATE,               -- Zagreb's day of the booking
    IN  _StartMin SMALLINT UNSIGNED,  -- minutes of the day
    IN  _EndMin   SMALLINT UNSIGNED,  -- at the latest 1440 (24:00)
    IN  _Guest    TINYINT UNSIGNED,   -- 1 = a guest plays (or the booking is for somebody who is not a member): the guest's price
    OUT _Cents    INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 step 11): WHAT A BOOKING OF A COURT COSTS -- THE ONE PLACE the price is worked out (BookingCreate
    -- freezes it; BookingDayGet sends the rules so the app's twin shows the same on the summary). courtPriceRules.ts courtPrice is
    -- the twin, step by step (courtPrices.db.spec.ts runs both on random rules and bookings):
    --   1. the rules that count: the club's (PlaceID NULL) and this court's, the weekday's bit (WEEKDAY(): Monday 0), the day inside
    --      the rule's period (a missing date is open), a window that is not empty;
    --   2. the booking is cut at every edge of those rules inside it;
    --   3. each piece takes THE COURT'S OWN RULE covering it, else THE CLUB'S (the lower RuleID of two), else none: free;
    --   4. per hour = the guest's price when _Guest, else the member's; + the lights' surcharge on a court with lights (Places.Lights);
    --   5. the sum of (per hour x minutes) / 60, rounded half up to the cent, once.
    -- Fills tmpCourtPriceLines (FromMin, ToMin, Minutes, RuleID, PerHour, LightsPerHour, Label); selects nothing.
    DECLARE mylights TINYINT UNSIGNED DEFAULT 0;
    DECLARE mywd INT DEFAULT 0;
    DECLARE mynum BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Cents = 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtPriceLines`;
    CREATE TEMPORARY TABLE `tmpCourtPriceLines` (
        `FromMin`        smallint UNSIGNED NOT NULL,
        `ToMin`          smallint UNSIGNED NOT NULL DEFAULT 0,
        `Minutes`        smallint UNSIGNED NOT NULL DEFAULT 0,
        `RuleID`         int UNSIGNED NULL DEFAULT NULL,
        `PerHour`        int UNSIGNED NOT NULL DEFAULT 0,
        `LightsPerHour`  int UNSIGNED NOT NULL DEFAULT 0,
        `Label`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        PRIMARY KEY (`FromMin`)
    ) ENGINE=MEMORY DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF _Day IS NULL OR IFNULL(_EndMin, 0) <= IFNULL(_StartMin, 0) THEN
        LEAVE MyProc;
    END IF;
    SET mywd = WEEKDAY(_Day);
    SELECT p.`Lights` INTO mylights FROM `Places` p WHERE p.`PlaceID` = _PlaceID AND p.`ClubID` = _ClubID LIMIT 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpPriceRules`;
    CREATE TEMPORARY TABLE `tmpPriceRules` (
        `RuleID`         int UNSIGNED NOT NULL,
        `Court`          tinyint UNSIGNED NOT NULL,
        `FromMin`        smallint UNSIGNED NOT NULL,
        `ToMin`          smallint UNSIGNED NOT NULL,
        `PerHour`        int UNSIGNED NOT NULL,
        `LightsPerHour`  int UNSIGNED NOT NULL,
        `Label`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        PRIMARY KEY (`RuleID`)
    ) ENGINE=MEMORY DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpPriceRules` (`RuleID`, `Court`, `FromMin`, `ToMin`, `PerHour`, `LightsPerHour`, `Label`)
        SELECT r.`RuleID`, IF(r.`PlaceID` IS NULL, 0, 1), TIME_TO_SEC(r.`FromTime`) DIV 60, TIME_TO_SEC(r.`ToTime`) DIV 60,
               IF(_Guest = 1, r.`GuestCents`, r.`MemberCents`), IF(mylights = 1, r.`LightsCents`, 0), r.`Label`
        FROM `CourtPriceRules` r
        WHERE r.`ClubID` = _ClubID AND (r.`PlaceID` IS NULL OR r.`PlaceID` = _PlaceID)
          AND ((r.`Days` >> mywd) & 1) = 1
          AND (r.`FromDate` IS NULL OR r.`FromDate` <= _Day) AND (r.`ToDate` IS NULL OR r.`ToDate` >= _Day)
          AND r.`ToTime` > r.`FromTime`;
    -- the cuts (a temporary table is opened once per statement: the next cut is read from a copy)
    DROP TEMPORARY TABLE IF EXISTS `tmpPriceCuts`;
    CREATE TEMPORARY TABLE `tmpPriceCuts` (`M` smallint UNSIGNED NOT NULL, PRIMARY KEY (`M`)) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpPriceCuts` (`M`) VALUES (_StartMin), (_EndMin);
    INSERT IGNORE INTO `tmpPriceCuts` (`M`) SELECT r.`FromMin` FROM `tmpPriceRules` r WHERE r.`FromMin` > _StartMin AND r.`FromMin` < _EndMin;
    INSERT IGNORE INTO `tmpPriceCuts` (`M`) SELECT r.`ToMin` FROM `tmpPriceRules` r WHERE r.`ToMin` > _StartMin AND r.`ToMin` < _EndMin;
    DROP TEMPORARY TABLE IF EXISTS `tmpPriceCuts2`;
    CREATE TEMPORARY TABLE `tmpPriceCuts2` (`M` smallint UNSIGNED NOT NULL, PRIMARY KEY (`M`)) ENGINE=MEMORY;
    INSERT INTO `tmpPriceCuts2` (`M`) SELECT c.`M` FROM `tmpPriceCuts` c;
    INSERT INTO `tmpCourtPriceLines` (`FromMin`, `ToMin`)
        SELECT c.`M`, (SELECT MIN(d.`M`) FROM `tmpPriceCuts2` d WHERE d.`M` > c.`M`) FROM `tmpPriceCuts` c WHERE c.`M` < _EndMin;
    UPDATE `tmpCourtPriceLines` l SET l.`Minutes` = l.`ToMin` - l.`FromMin`;
    UPDATE `tmpCourtPriceLines` l
        SET l.`RuleID` = (SELECT r.`RuleID` FROM `tmpPriceRules` r WHERE r.`FromMin` <= l.`FromMin` AND r.`ToMin` >= l.`ToMin`
                          ORDER BY r.`Court` DESC, r.`RuleID` LIMIT 1);
    UPDATE `tmpCourtPriceLines` l INNER JOIN `tmpPriceRules` r ON r.`RuleID` = l.`RuleID`
        SET l.`PerHour` = r.`PerHour`, l.`LightsPerHour` = r.`LightsPerHour`, l.`Label` = r.`Label`;
    SELECT IFNULL(SUM((l.`PerHour` + l.`LightsPerHour`) * l.`Minutes`), 0) INTO mynum FROM `tmpCourtPriceLines` l;
    SET _Cents = FLOOR((mynum + 30) / 60);
    DROP TEMPORARY TABLE IF EXISTS `tmpPriceCuts`;
    DROP TEMPORARY TABLE IF EXISTS `tmpPriceCuts2`;
    DROP TEMPORARY TABLE IF EXISTS `tmpPriceRules`;
END $$

DELIMITER ;
