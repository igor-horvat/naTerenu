USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingGet`;
DELIMITER $$
CREATE PROCEDURE `BookingGet`(
    IN _UserID    INT UNSIGNED,
    IN _BookingID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE BOOKING (PLAN §4.18 step 6; task 70): its page in the app. WHO: the booker, the member it is for (own), their
    -- guardian (full) and helper (pratnja: reads only), and the club's staff. Who booked it is a name only to staff and to
    -- the booker; the players' names to everybody who may read the booking. No phone, no e-mail of a member: the club's
    -- contact (its public phone and e-mail) is there for "too late to cancel".
    -- THE PRICE (task 71, PLAN §4.18 steps 11-14): what it cost when booked (frozen: PriceCents and its lines), what it owes now
    -- (BillCents: cancelled in time nothing, late the club's rule, a no-show keeps it) and, to the member's own and guardian and to
    -- the president and the treasurer, the charge that carries it ('charges': a booking's own, the month's, a no-show's fee) with
    -- its state. The staff's no-show mark (my.CanNoShow once it has started) and what cancelling now would cost (my.CancelLate).
    -- Codes: 118065 no such booking for you.
    -- Sets: booking, players, my { Staff, Mine, Level, CanCancel, CancelUntil, TooLate, Over, PricesOn, Billing, LateCancel,
    --       CancelLate, CanNoShow, NoShowCents }, club { ClubID, ClubName, ContactPhone, ContactEmail }, charges.
    DECLARE myclub, myfor, mybooker INT UNSIGNED DEFAULT 0;
    DECLARE mystat VARCHAR(10) DEFAULT NULL;
    DECLARE mystart, myend, mynow DATETIME;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff, mymine TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE myslot, mymin, mymax, myahead, mymaxopen, mycancel SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myseenames TINYINT UNSIGNED DEFAULT 0;
    DECLARE mypricecode INT DEFAULT 0;
    DECLARE mypriced, myseemoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    SELECT b.`ClubID`, IFNULL(b.`ForMemberID`, 0), IFNULL(b.`BookedByUserID`, 0), b.`Status`, b.`StartLocal`, b.`EndLocal`
        INTO myclub, myfor, mybooker, mystat, mystart, myend
        FROM `Bookings` b WHERE b.`BookingID` = IFNULL(_BookingID, 0) LIMIT 1;
    IF mystat IS NULL THEN
        SELECT 118065 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR mycoach = 1, 1, 0);
    IF myfor > 0 THEN
        CALL `MemberAccessCheck`(_UserID, myfor, mylevel, mymemberclub);
        IF mymemberclub <> myclub THEN
            SET mylevel = '';
        END IF;
    END IF;
    SET mymine = IF(mybooker = _UserID OR mylevel IN ('own', 'full'), 1, 0);
    IF mystaff = 0 AND mymine = 0 AND mylevel <> 'helper' THEN
        SELECT 118065 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    CALL `CourtRulesRead`(myclub, myslot, mymin, mymax, myahead, mymaxopen, mycancel, myseenames);
    CALL `ClubFeatureCheck`(myclub, 'courtPrices', mypricecode);
    SET mypriced = IF(mypricecode = 0, 1, 0);
    CALL `CourtPriceSettingsRead`(myclub, mybilling, mydue, mylaterule, mynoshow, mystop);
    SET myseemoney = IF(mylevel IN ('own', 'full') OR mypres = 1 OR mytreas = 1, 1, 0);
    SELECT 'booking' AS _set, b.`BookingID`, b.`ClubID`, b.`PlaceID`, p.`Name` AS `Court`,
            DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
            DATE_FORMAT(b.`StartUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `StartUtc`,
            b.`ForMemberID`, b.`ForName`, IF(mystaff = 1 OR mybooker = _UserID, b.`BookedByName`, '') AS `BookedByName`,
            IF(mybooker = _UserID, 1, 0) AS `BookedByMe`, b.`Source`, b.`Status`,
            DATE_FORMAT(b.`CancelledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CancelledAt`, b.`CancelledBy`,
            IF(mystaff = 1 OR b.`CancelledByUserID` = _UserID, b.`CancelledByName`, '') AS `CancelledByName`, b.`CancelReason`,
            b.`CancelLate`, b.`Priced`, b.`PriceCents`, b.`PriceGuest`, b.`PriceLines`, b.`BillCents`, b.`NoShow`,
            IF(mystaff = 1, DATE_FORMAT(b.`NoShowAt`, '%Y-%m-%dT%H:%i:%sZ'), NULL) AS `NoShowAt`, IF(mystaff = 1, b.`NoShowByName`, '') AS `NoShowByName`
        FROM `Bookings` b INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        WHERE b.`BookingID` = _BookingID;
    SELECT 'players' AS _set, bp.`Ord`, bp.`MemberID`,
            IF(bp.`MemberID` IS NULL, bp.`GuestName`, CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`)))) AS `Name`,
            IF(bp.`MemberID` IS NULL, 1, 0) AS `Guest`
        FROM `BookingPlayers` bp LEFT JOIN `ClubMembers` m ON m.`MemberID` = bp.`MemberID`
        WHERE bp.`BookingID` = _BookingID ORDER BY bp.`Ord`;
    SELECT 'my' AS _set, mystaff AS `Staff`, mymine AS `Mine`, mylevel AS `Level`,
            DATE_FORMAT(mystart - INTERVAL mycancel HOUR, '%Y-%m-%d %H:%i') AS `CancelUntil`, mycancel AS `CancelHours`,
            IF(mystat = 'booked' AND myend > mynow AND (mystaff = 1 OR (mymine = 1 AND mystart - INTERVAL mycancel HOUR > mynow)), 1, 0) AS `CanCancel`,
            IF(mystat = 'booked' AND myend > mynow AND mystaff = 0 AND mymine = 1 AND mystart - INTERVAL mycancel HOUR <= mynow, 1, 0) AS `TooLate`,
            IF(mystat = 'booked' AND myend <= mynow, 1, 0) AS `Over`,
            mypriced AS `PricesOn`, mybilling AS `Billing`, mylaterule AS `LateCancel`,
            IF(mystaff = 1 AND mystat = 'booked' AND myend > mynow AND mystart - INTERVAL mycancel HOUR <= mynow, 1, 0) AS `CancelLate`,
            IF(mystaff = 1 AND mystat = 'booked' AND mystart <= mynow, 1, 0) AS `CanNoShow`,
            IF(mystaff = 1 AND mypriced = 1, mynoshow, 0) AS `NoShowCents`;
    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`ContactPhone`, c.`ContactEmail`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'charges' AS _set, ch.`ChargeID`, IF(ch.`ChargeID` = b.`FeeChargeID`, 'noShow', IF(ch.`PlanNo` = 9000, 'month', 'booking')) AS `For`,
            ch.`PlanName`, ch.`AmountCents`, ch.`PaidCents`, ch.`Status`, DATE_FORMAT(ch.`DueDate`, '%Y-%m-%d') AS `DueDate`, ch.`Reference`
        FROM `Bookings` b INNER JOIN `Charges` ch ON ch.`ChargeID` IN (b.`ChargeID`, b.`FeeChargeID`)
        WHERE b.`BookingID` = _BookingID AND myseemoney = 1
        ORDER BY ch.`ChargeID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
