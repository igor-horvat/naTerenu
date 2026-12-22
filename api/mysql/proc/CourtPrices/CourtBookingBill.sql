USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtBookingBill`;
DELIMITER $$
CREATE PROCEDURE `CourtBookingBill`(
    IN  _BookingID INT UNSIGNED,
    IN  _ByUserID  INT UNSIGNED,
    IN  _ByName    VARCHAR(101),
    IN  _Reason    VARCHAR(300),      -- why an old charge goes (its cancel reason)
    OUT _Slips     INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 steps 12-13): A BOOKING'S OWN CHARGE FOLLOWS WHAT IT OWES (Bookings.BillCents), inside the caller's
    -- transaction (BookingCreate, BookingCancel). Only with the club's billing PER BOOKING, and only for a priced booking of a member:
    --   no charge yet and something owed   -> one is made (CourtChargeMake: 'Teren 1, 12.11. 19:00-20:00'), Bookings.ChargeID set
    --   its charge is live, another amount -> it goes (CourtChargeDrop: what was paid becomes the member's credit) and, when something
    --                                         is still owed (the late rule's half), a new one is made for that ('…, kasno otkazano')
    -- A charge the treasurer cancelled or wrote off stays as it is (forgiven), and the month's charge (PlanNo 9000) is never touched:
    -- what a booking billed monthly owes is summed by the charge run once its month is over (CourtChargesRun). A rule changed since the
    -- booking changes nothing: BillCents comes from the frozen PriceCents. Selects nothing.
    DECLARE myclub, myfor, mycharge, mynew, mybill, myamount INT UNSIGNED DEFAULT 0;
    DECLARE mypriced, mylate TINYINT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mychstatus VARCHAR(12) DEFAULT NULL;
    DECLARE mystart, myend DATETIME DEFAULT NULL;
    DECLARE mycourt VARCHAR(100) DEFAULT '';
    DECLARE myname VARCHAR(80) DEFAULT '';
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Slips = 0;
    SELECT b.`ClubID`, IFNULL(b.`ForMemberID`, 0), IFNULL(b.`ChargeID`, 0), b.`BillCents`, b.`Priced`, b.`CancelLate`, b.`StartLocal`, b.`EndLocal`, p.`Name`
        INTO myclub, myfor, mycharge, mybill, mypriced, mylate, mystart, myend, mycourt
        FROM `Bookings` b INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID` WHERE b.`BookingID` = _BookingID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR myfor = 0 OR mypriced = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `CourtPriceSettingsRead`(myclub, mybilling, mydue, mylaterule, mynoshow, mystop);
    IF mybilling <> 'booking' THEN
        LEAVE MyProc;
    END IF;
    IF mycharge > 0 THEN
        SELECT ch.`PlanNo`, ch.`AmountCents`, ch.`Status` INTO myplanno, myamount, mychstatus FROM `Charges` ch WHERE ch.`ChargeID` = mycharge LIMIT 1;
        IF IFNULL(mychstatus, '') NOT IN ('open', 'partly', 'paid') OR myplanno NOT BETWEEN 9001 AND 9999 OR myamount = mybill THEN
            LEAVE MyProc;
        END IF;
        CALL `CourtChargeDrop`(mycharge, _Reason, _ByUserID, _ByName);
        UPDATE `Bookings` SET `ChargeID` = NULL WHERE `BookingID` = _BookingID;
    END IF;
    IF mybill > 0 THEN
        SET myname = LEFT(CONCAT(mycourt, ', ', DAY(mystart), '.', MONTH(mystart), '. ', DATE_FORMAT(mystart, '%H:%i'), '-',
                                 IF(DATE(myend) > DATE(mystart), '24:00', DATE_FORMAT(myend, '%H:%i')), IF(mylate = 1, ', kasno otkazano', '')), 80);
        CALL `CourtChargeMake`(myfor, DATE_FORMAT(mystart, '%Y%m'), 0, myname, mybill, mydue, _ByUserID, _ByName, mynew, _Slips);
        IF mynew > 0 THEN
            UPDATE `Bookings` SET `ChargeID` = mynew WHERE `BookingID` = _BookingID;
        END IF;
    END IF;
END $$

DELIMITER ;
