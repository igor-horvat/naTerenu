USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingDayGet`;
DELIMITER $$
CREATE PROCEDURE `BookingDayGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Day    DATE                  -- Zagreb's day
)
MyProc:BEGIN
    -- THE DAY'S SHEET OF THE COURTS (PLAN §4.18 steps 4-7; task 70): the app's Rezerviraj teren and Klub › Tereni, the
    -- console's Rezervacije. WHO: the club's staff (president, treasurer, secretary, coach) -- also in setup, to prepare --,
    -- and a member of the club with an account, or a guardian or helper of one, while the club is active or paused.
    -- The feature 'booking' must be on (ClubFeatureCheck: NK Primjer gets 118036).
    -- WHAT A MEMBER SEES OF OTHER BOOKINGS: the time only -- "zauzeto" -- unless the club's rule MembersSeeNames is on; their own
    -- (booked by them, or for a member they act for) with the name. Staff see every name. Never a phone or an e-mail. A club
    -- event shows its kind to everybody and its title to staff; a block its reason.
    -- Codes: 117001 | 117009 setup (members) | 118035-118037 | 118062 nobody of yours in this club.
    -- THE PRICES (task 71, PLAN §4.18 steps 11, 15), with the feature 'courtPrices' on (my.PricesOn): the club's price rules (the
    -- app's twin of CourtPriceFill shows the price on the summary before Rezerviraj; BookingCreate works it out again and freezes it),
    -- the billing words, a booking's price to whom sees its name, and per member I may book for what is overdue and whether the
    -- club's stop holds (mine.Stopped: the page says why in words before anything is tapped). my.FiscalNotice for the staff.
    -- Sets: my, courts (with the day's hours), busy, mine (the members I may book for: own and full), priceRules.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myslot, mymin, mymax, myahead, mymaxopen, mycancel SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myseenames TINYINT UNSIGNED DEFAULT 0;
    DECLARE mynow DATETIME;
    DECLARE myday DATE;
    DECLARE mypricecode INT DEFAULT 0;
    DECLARE mypriced TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    DECLARE myplain, mybooks, mynotice TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR mycoach = 1, 1, 0);
    CALL `BookingMyMembersFill`(_UserID, _ClubID);
    IF mystaff = 0 AND NOT EXISTS (SELECT 1 FROM `tmpBookMine`) THEN
        SELECT 118062 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystaff = 0 AND mystatus NOT IN ('active', 'paused') THEN
        SELECT IF(mystatus = 'closed', 117003, 117009) AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'closed' THEN
        SELECT 117003 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'booking', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    SET myday = IFNULL(_Day, DATE(mynow));
    CALL `CourtRulesRead`(_ClubID, myslot, mymin, mymax, myahead, mymaxopen, mycancel, myseenames);
    CALL `CourtHoursFill`(_ClubID, myday);
    CALL `CourtBusyFill`(_ClubID, myday, myday);
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mypricecode);
    SET mypriced = IF(mypricecode = 0, 1, 0);
    IF mypriced = 1 THEN
        CALL `CourtPriceSettingsRead`(_ClubID, mybilling, mydue, mylaterule, mynoshow, mystop);
        CALL `ClubTaxSwitchesGet`(_ClubID, myplain, mybooks, mynotice);
    END IF;
    SELECT 'my' AS _set, _ClubID AS `ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, mystaff AS `Staff`,
            IF(mypres = 1 OR mytreas = 1 OR mysec = 1, 1, 0) AS `CanBlock`,
            DATE_FORMAT(myday, '%Y-%m-%d') AS `Day`, DATE_FORMAT(mynow, '%Y-%m-%d %H:%i') AS `Now`,
            myslot AS `SlotMinutes`, mymin AS `MinMinutes`, mymax AS `MaxMinutes`, myahead AS `DaysAhead`, mymaxopen AS `MaxOpen`,
            mycancel AS `CancelHours`, myseenames AS `MembersSeeNames`, c.`MembersSeeList`,
            DATE_FORMAT(DATE(mynow) + INTERVAL myahead DAY, '%Y-%m-%d') AS `LastDay`,
            mypriced AS `PricesOn`, IF(mypriced = 1, mybilling, '') AS `Billing`, IF(mypriced = 1, mydue, 0) AS `DueDays`,
            IF(mypriced = 1, mylaterule, '') AS `LateCancel`, IF(mypriced = 1 AND mystaff = 1, mynoshow, 0) AS `NoShowCents`,
            IF(mypriced = 1, mystop, 0) AS `StopOverdueCents`, IF(mypriced = 1 AND mystaff = 1, mynotice, 0) AS `FiscalNotice`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'courts' AS _set, p.`PlaceID`, p.`Name`, p.`Surface`, p.`Indoor`, p.`Lights`, p.`Bookable`,
            (SELECT GROUP_CONCAT(s.`Sport` ORDER BY s.`Sport` SEPARATOR ', ') FROM `CourtSections` cs
                INNER JOIN `Sections` s ON s.`SectionID` = cs.`SectionID` WHERE cs.`PlaceID` = p.`PlaceID`) AS `Sports`,
            TIME_FORMAT(h.`OpensAt`, '%H:%i') AS `OpensAt`, TIME_FORMAT(h.`ClosesAt`, '%H:%i') AS `ClosesAt`, h.`PeriodName`
        FROM `tmpCourtHours` h INNER JOIN `Places` p ON p.`PlaceID` = h.`PlaceID`
        ORDER BY p.`Name`, p.`PlaceID`;
    SELECT 'busy' AS _set, t.`PlaceID`, DATE_FORMAT(t.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`,
            DATE_FORMAT(t.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, t.`Kind`,
            IF(t.`Kind` = 'booking' AND mystaff = 0 AND mb.`BookingID` IS NULL, 0, t.`RefID`) AS `RefID`,
            IF(t.`Kind` = 'booking' AND mb.`BookingID` IS NOT NULL, 1, 0) AS `Mine`,
            IF(t.`Kind` = 'event', e.`Kind`, '') AS `EventKind`,
            CASE
                WHEN t.`Kind` = 'booking' AND (mystaff = 1 OR myseenames = 1 OR mb.`BookingID` IS NOT NULL) THEN b.`ForName`
                WHEN t.`Kind` = 'event' AND mystaff = 1 THEN t.`Title`
                WHEN t.`Kind` = 'block' THEN t.`Title`
                WHEN t.`Kind` = 'lesson' AND mystaff = 1 THEN t.`Title`
                ELSE ''
            END AS `Title`,
            IF(t.`Kind` = 'booking' AND (mystaff = 1 OR myseenames = 1 OR mb.`BookingID` IS NOT NULL),
               (SELECT GROUP_CONCAT(IF(bp.`MemberID` IS NULL, bp.`GuestName`, CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`))))
                       ORDER BY bp.`Ord` SEPARATOR ', ')
                FROM `BookingPlayers` bp LEFT JOIN `ClubMembers` m ON m.`MemberID` = bp.`MemberID` WHERE bp.`BookingID` = t.`RefID`), '') AS `Players`,
            IF(t.`Kind` = 'booking' AND mystaff = 1, b.`Source`, '') AS `Source`,
            IF(t.`Kind` = 'booking' AND (mystaff = 1 OR mb.`BookingID` IS NOT NULL), IFNULL(b.`Priced`, 0), 0) AS `Priced`,
            IF(t.`Kind` = 'booking' AND (mystaff = 1 OR mb.`BookingID` IS NOT NULL), IFNULL(b.`PriceCents`, 0), 0) AS `PriceCents`,
            IF(t.`Kind` = 'booking' AND mystaff = 1, IFNULL(b.`NoShow`, 0), 0) AS `NoShow`
        FROM `tmpCourtBusy` t
        LEFT JOIN `Bookings` b ON t.`Kind` = 'booking' AND b.`BookingID` = t.`RefID`
        LEFT JOIN `Events` e ON t.`Kind` = 'event' AND e.`EventID` = t.`RefID`
        LEFT JOIN (SELECT bb.`BookingID` FROM `Bookings` bb
                   WHERE bb.`ClubID` = _ClubID AND bb.`Status` = 'booked'
                     AND (bb.`BookedByUserID` = _UserID OR bb.`ForMemberID` IN (SELECT tm.`MemberID` FROM `tmpBookMine` tm))) mb
            ON t.`Kind` = 'booking' AND mb.`BookingID` = t.`RefID`
        ORDER BY t.`PlaceID`, t.`StartLocal`;
    -- what each of my members owes past its due date (MemberOverdueGet's rule, in one statement), and the stop
    SELECT 'mine' AS _set, tm.`MemberID`, tm.`Name`, tm.`Surname`, tm.`Level`,
            (SELECT COUNT(*) FROM `Bookings` b2 WHERE b2.`ForMemberID` = tm.`MemberID` AND b2.`Status` = 'booked' AND b2.`EndLocal` > mynow) AS `OpenCount`,
            CAST(IF(mypriced = 1 AND mystop > 0, IFNULL(o.`Cents`, 0), 0) AS SIGNED) AS `OverdueCents`,
            IF(mypriced = 1 AND mystop > 0 AND mystaff = 0 AND IFNULL(o.`Cents`, 0) > mystop, 1, 0) AS `Stopped`
        FROM `tmpBookMine` tm
        LEFT JOIN (SELECT ch.`MemberID`, CAST(SUM(ch.`AmountCents` - ch.`PaidCents`) AS UNSIGNED) AS `Cents`
                   FROM `Charges` ch
                   WHERE ch.`ClubID` = _ClubID AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')
                     AND ch.`AmountCents` > ch.`PaidCents` AND ch.`DueDate` < DATE(mynow)
                   GROUP BY ch.`MemberID`) o ON o.`MemberID` = tm.`MemberID`
        WHERE tm.`Level` IN ('own', 'full')
        ORDER BY tm.`Level` = 'own' DESC, tm.`Name`, tm.`Surname`;
    SELECT 'priceRules' AS _set, r.`RuleID`, r.`PlaceID`, r.`Label`, r.`Days`, TIME_FORMAT(r.`FromTime`, '%H:%i') AS `FromTime`,
            IF(r.`ToTime` >= '24:00:00', '24:00', TIME_FORMAT(r.`ToTime`, '%H:%i')) AS `ToTime`,
            DATE_FORMAT(r.`FromDate`, '%Y-%m-%d') AS `FromDate`, DATE_FORMAT(r.`ToDate`, '%Y-%m-%d') AS `ToDate`,
            r.`MemberCents`, r.`GuestCents`, r.`LightsCents`
        FROM `CourtPriceRules` r
        WHERE mypriced = 1 AND r.`ClubID` = _ClubID
        ORDER BY r.`RuleID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
