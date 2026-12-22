USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtChargeMake`;
DELIMITER $$
CREATE PROCEDURE `CourtChargeMake`(
    IN  _MemberID INT UNSIGNED,
    IN  _Period   CHAR(6),            -- the month of the booking(s), 'YYYYMM'
    IN  _Monthly  TINYINT UNSIGNED,   -- 1 = the month's charge (PlanNo 9000), 0 = a booking's own or a no-show's (9001..9999)
    IN  _Name     VARCHAR(80),        -- the charge's PlanName: what it is for, in Croatian (courtPriceRules.ts *ChargeName)
    IN  _Cents    INT UNSIGNED,
    IN  _DueDays  SMALLINT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,       -- NULL = nobody (the daily step)
    IN  _ByName   VARCHAR(101),
    OUT _ChargeID INT UNSIGNED,       -- 0 = nothing made (no amount, or the reference does not fit)
    OUT _Slips    INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 step 12, §4.3): THE ONE PLACE A COURT CHARGE IS MADE, inside the caller's transaction (BookingCreate
    -- per booking, BookingCancel's late rule, BookingNoShowSet's fee, CourtChargesRun's month): a Charges row of Kind 'fee' with
    -- IncomeType 'court' and no fee plan, P3 from CourtPlanNoNext, the HR01 reference (FeeReference), issued today (Zagreb) and due
    -- in _DueDays; then, as every issued charge (ClubChargeIssueOne): the member's credit pays it first (MemberCreditApply) and its
    -- slips are made (SlipsMakeForCharge: nothing in setup, nothing without the club's default account; a charge paid in full by a
    -- credit gets none). From there it is a fee like every other: the slip and its mail, the reminders, the matching, the cash, the
    -- treasury entry (of the type 'court', Najam terena). A member who left is charged too: the hours were played.
    -- Selects nothing.
    DECLARE myclub, mymemberno INT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mycredit INT UNSIGNED DEFAULT 0;
    DECLARE mywhy VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ChargeID = 0, _Slips = 0;
    IF IFNULL(_Cents, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT m.`ClubID`, m.`MemberNo` INTO myclub, mymemberno FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `CourtPlanNoNext`(_MemberID, _Period, _Monthly, myplanno);
    IF myplanno = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `FeeReference`(mymemberno, _Period, myplanno, myref);
    IF myref IS NULL THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `DiscountCents`,
            `AmountCents`, `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _MemberID, 'fee', NULL, myplanno, LEFT(IFNULL(_Name, ''), 80), 'court', _Period, _Cents, 0,
            _Cents, mytoday + INTERVAL IFNULL(_DueDays, 8) DAY, mytoday, 'HR01', myref, 'open', _ByUserID, LEFT(IFNULL(_ByName, ''), 101));
    SET _ChargeID = LAST_INSERT_ID();
    CALL `MemberCreditApply`(_MemberID, _ByUserID, LEFT(IFNULL(_ByName, ''), 101), mycredit);
    CALL `SlipsMakeForCharge`(_ChargeID, 0, _Slips, mywhy);
END $$

DELIMITER ;
