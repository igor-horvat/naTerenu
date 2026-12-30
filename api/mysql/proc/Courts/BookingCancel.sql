USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingCancel`;
DELIMITER $$
CREATE PROCEDURE `BookingCancel`(
    IN _UserID    INT UNSIGNED,
    IN _BookingID INT UNSIGNED,
    IN _Reason    VARCHAR(200),
    IN _Waive     TINYINT UNSIGNED   -- staff only (task 71): a late cancel owes nothing (the clash card's cancel for the club's own event)
)
MyProc:BEGIN
    -- CANCEL A BOOKING (PLAN §4.18 steps 3, 6, 7; task 70).
    --   the booker, or the member it is for (own) and their guardian (full): until CancelHours before the start (CourtRules;
    --     after that 118066: the page shows the club's contact); the reason is optional. A helper never.
    --   the club's staff (president, treasurer, secretary, coach): any booking not over yet, WITH A REASON (118068); the
    --     booker -- and the member's own account, when it is not the booker's -- get a 'booking_cancelled' alert and a push
    --     (ClubSendCheck 'parents': nothing leaves a club that is not active).
    -- Cancelling needs no feature check: what was booked can be cancelled after the president switched booking off.
    -- THE PRICE (task 71, PLAN §4.18 step 13): cancelled IN TIME (before the cancel window) a priced booking owes nothing; cancelled
    -- LATE -- only the staff can, inside the window -- the club's rule (CourtPriceSettings.LateCancel: none, half, all of its frozen
    -- price) unless the staff waive it (_Waive). Bookings.BillCents and CancelLate say it; with the billing per booking its charge
    -- follows in the same transaction (CourtBookingBill: dropped -- what was paid becomes the member's credit --, or the late part
    -- charged); billed monthly the month's run sums what is left. courtPriceRules.ts cancelBill is the twin.
    -- Codes: 118065 no such booking for you | 117003 | 117004 | 118066 too late | 118067 cancelled or over | 118068 the reason.
    -- Sets: booking { BookingID, ClubID, Status, Late, BillCents, ChargeID, Slips }, alerts.
    DECLARE myclub, myplace, myfor, mybooker INT UNSIGNED DEFAULT 0;
    DECLARE mystat VARCHAR(10) DEFAULT NULL;
    DECLARE mystart, myend, mynow DATETIME;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff, mymine TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myslot, mymin, mymax, myahead, mymaxopen, mycancel SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myseenames TINYINT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 200);
    DECLARE myname VARCHAR(100) DEFAULT '';
    DECLARE mycourt VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE mypriced, mylate, mywaive TINYINT UNSIGNED DEFAULT 0;
    DECLARE myprice, mybill, myslips INT UNSIGNED DEFAULT 0;
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BookingCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT b.`ClubID`, b.`PlaceID`, IFNULL(b.`ForMemberID`, 0), IFNULL(b.`BookedByUserID`, 0), b.`Status`, b.`StartLocal`, b.`EndLocal`,
           b.`Priced`, b.`PriceCents`
        INTO myclub, myplace, myfor, mybooker, mystat, mystart, myend, mypriced, myprice
        FROM `Bookings` b WHERE b.`BookingID` = IFNULL(_BookingID, 0) LIMIT 1;
    IF mystat IS NULL THEN
        SELECT 118065 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR mycoach = 1, 1, 0);
    IF myfor > 0 THEN
        CALL `MemberAccessCheck`(_UserID, myfor, mylevel, mymemberclub);
    END IF;
    SET mymine = IF(mybooker = _UserID OR (mylevel IN ('own', 'full') AND mymemberclub = myclub), 1, 0);
    IF mystaff = 0 AND mymine = 0 THEN
        SELECT 118065 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: a booking may always be given back
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    IF mystat <> 'booked' OR myend <= mynow THEN
        SELECT 118067 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `CourtRulesRead`(myclub, myslot, mymin, mymax, myahead, mymaxopen, mycancel, myseenames);
    IF mystaff = 0 AND mystart - INTERVAL mycancel HOUR <= mynow THEN
        SELECT 118066 AS exit_code; LEAVE MyProc;
    END IF;
    -- staff cancelling somebody else's booking say why (their own, made for themselves, as a member does)
    IF mystaff = 1 AND mymine = 0 AND CHAR_LENGTH(myreason) < 3 THEN
        SELECT 118068 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT p.`Name` INTO mycourt FROM `Places` p WHERE p.`PlaceID` = myplace;
    -- what it owes now (cancelBill): late = inside the cancel window (only the staff get here then)
    SET mylate = IF(mystart - INTERVAL mycancel HOUR <= mynow, 1, 0);
    SET mywaive = IF(mystaff = 1 AND IFNULL(_Waive, 0) = 1, 1, 0);
    CALL `CourtPriceSettingsRead`(myclub, mybilling, mydue, mylaterule, mynoshow, mystop);
    SET mybill = IF(mypriced = 0 OR mylate = 0 OR mywaive = 1, 0,
                    IF(mylaterule = 'none', 0, IF(mylaterule = 'half', (myprice + 1) DIV 2, myprice)));
    START TRANSACTION;
    UPDATE `Bookings` SET `Status` = 'cancelled', `CancelledAt` = UTC_TIMESTAMP(), `CancelledBy` = IF(mymine = 1, 'booker', 'staff'),
            `CancelledByUserID` = _UserID, `CancelledByName` = IFNULL(myname, ''), `CancelReason` = myreason,
            `CancelLate` = mylate, `BillCents` = mybill
        WHERE `BookingID` = _BookingID AND `Status` = 'booked';
    IF mypriced = 1 THEN
        CALL `CourtBookingBill`(_BookingID, _UserID, IFNULL(myname, ''),
            LEFT(CONCAT('Rezervacija otkazana', IF(mylate = 1, ' kasno', ' na vrijeme'), IF(myreason = '', '', CONCAT(': ', myreason))), 300), myslips);
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF mymine = 0 THEN
        CALL `ClubSendCheck`(myclub, 'parents', mycode);
        IF mycode = 0 THEN
            SET myhr = LEFT(CONCAT('Rezervacija je otkazana: ', mycourt, ', ', ELT(WEEKDAY(mystart) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ',
                       DATE_FORMAT(mystart, '%e.%c. %H:%i'), '–', DATE_FORMAT(myend, '%H:%i'), ' (', myreason, ')'), 255);
            SET myen = LEFT(CONCAT('Booking cancelled: ', mycourt, ', ', ELT(WEEKDAY(mystart) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ',
                       DAY(mystart), ' ', ELT(MONTH(mystart), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ',
                       DATE_FORMAT(mystart, '%H:%i'), '–', DATE_FORMAT(myend, '%H:%i'), ' (', myreason, ')'), 255);
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT DISTINCT u.`UserID`, _UserID, 'booking_cancelled', _BookingID, IF(u.`LangID` = 5, myhr, myen)
                FROM `Users` u
                WHERE u.`DeletedAt` IS NULL AND u.`Activity` = 1 AND u.`UserID` <> _UserID
                  AND (u.`UserID` = mybooker
                       OR u.`UserID` IN (SELECT p.`UserID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                                         WHERE m.`MemberID` = myfor AND p.`UserID` IS NOT NULL));
        END IF;
    END IF;
    COMMIT;
    SELECT 'booking' AS _set, b.`BookingID`, b.`ClubID`, b.`Status`, b.`CancelLate` AS `Late`, b.`BillCents`, b.`ChargeID`, myslips AS `Slips`
        FROM `Bookings` b WHERE b.`BookingID` = _BookingID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'booking_cancelled' AND n.`RefID` = _BookingID AND n.`FromUserID` <=> _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
