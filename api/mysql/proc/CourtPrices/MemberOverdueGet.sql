USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberOverdueGet`;
DELIMITER $$
CREATE PROCEDURE `MemberOverdueGet`(
    IN  _MemberID INT UNSIGNED,
    OUT _Cents    INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 step 15): what a member owes PAST ITS DUE DATE -- every open or partly paid fee, court charge and
    -- opening debt whose due date is before today (Zagreb's), what is still open of each. The overdue stop compares it with the club's
    -- CourtPriceSettings.StopOverdueCents (BookingCreate refuses 118080; BookingDayGet says it before). Selects nothing.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Cents = 0;
    SELECT CAST(IFNULL(SUM(ch.`AmountCents` - ch.`PaidCents`), 0) AS UNSIGNED) INTO _Cents
        FROM `Charges` ch
        WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')
          AND ch.`AmountCents` > ch.`PaidCents` AND ch.`DueDate` < mytoday;
END $$

DELIMITER ;
