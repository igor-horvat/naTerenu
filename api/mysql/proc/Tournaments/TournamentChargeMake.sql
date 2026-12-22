USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentChargeMake`;
DELIMITER $$
CREATE PROCEDURE `TournamentChargeMake`(
    IN  _MemberID INT UNSIGNED,
    IN  _Name     VARCHAR(80),        -- the charge's PlanName: "Kotizacija: <turnir> - <disciplina>" (tournamentRules.ts feeChargeName)
    IN  _Cents    INT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,
    IN  _ByName   VARCHAR(101),
    OUT _ChargeID INT UNSIGNED,       -- 0 = nothing made (no amount, or the reference does not fit)
    OUT _Slips    INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 74, PLAN §4.21 step 1): THE ENTRY FEE (KOTIZACIJA) ON THE MEMBER'S ACCOUNT: income type 'event_fee' (PLAN §4.3),
    -- no fee plan, P3 of the reference from the courts' numbers (CourtPlanNoNext: 9001..9999 per member and month, shared with the
    -- court and lesson charges, so a reference is never given twice), due in 8 days, the member's credit applied, its slip made (and
    -- mailed by the caller's kick). The one place a tournament's charge is made; CourtChargeDrop takes it back. Inside the caller's
    -- transaction, under its lock of the event's row. Selects nothing.
    DECLARE myclub, mymemberno INT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myperiod CHAR(6);
    DECLARE mycredit INT UNSIGNED DEFAULT 0;
    DECLARE mywhy VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ChargeID = 0, _Slips = 0;
    SET myperiod = DATE_FORMAT(mytoday, '%Y%m');
    IF IFNULL(_Cents, 0) = 0 OR IFNULL(_MemberID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT m.`ClubID`, m.`MemberNo` INTO myclub, mymemberno FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `CourtPlanNoNext`(_MemberID, myperiod, 0, myplanno);
    IF myplanno = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `FeeReference`(mymemberno, myperiod, myplanno, myref);
    IF myref IS NULL THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `DiscountCents`,
            `AmountCents`, `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _MemberID, 'fee', NULL, myplanno, LEFT(IFNULL(_Name, ''), 80), 'event_fee', myperiod, _Cents, 0,
            _Cents, mytoday + INTERVAL 8 DAY, mytoday, 'HR01', myref, 'open', _ByUserID, LEFT(IFNULL(_ByName, ''), 101));
    SET _ChargeID = LAST_INSERT_ID();
    CALL `MemberCreditApply`(_MemberID, _ByUserID, LEFT(IFNULL(_ByName, ''), 101), mycredit);
    CALL `SlipsMakeForCharge`(_ChargeID, 0, _Slips, mywhy);
END $$

DELIMITER ;
