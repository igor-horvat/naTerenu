USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonChargeMake`;
DELIMITER $$
CREATE PROCEDURE `LessonChargeMake`(
    IN  _MemberID INT UNSIGNED,
    IN  _Period   CHAR(6),            -- the month of the lesson (or of the pack's purchase), 'YYYYMM'
    IN  _Name     VARCHAR(80),        -- the charge's PlanName, in Croatian (lessonRules.ts lessonChargeName / packChargeName)
    IN  _Cents    INT UNSIGNED,
    IN  _DueDays  SMALLINT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,
    IN  _ByName   VARCHAR(101),
    OUT _ChargeID INT UNSIGNED,       -- 0 = nothing made (no amount, or the reference does not fit)
    OUT _Slips    INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 72, PLAN §4.19 step 5): ONE CHARGE ON THE MEMBER'S ACCOUNT FOR A PRIVATE LESSON, A NO-SHOW OR A PACK: income type
    -- 'training' (PLAN §4.3, the books' Treninzi; the accountant's question 21), no fee plan, P3 of the reference from the courts'
    -- numbers (CourtPlanNoNext: 9001..9999 per member and month, shared with the court charges, so a reference is never given
    -- twice), the club's days to pay, the member's credit applied, its slip made (and mailed by the caller's kick). The one place a
    -- lesson's charge is made, as CourtChargeMake is the courts'. Selects nothing.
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
    CALL `CourtPlanNoNext`(_MemberID, _Period, 0, myplanno);
    IF myplanno = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `FeeReference`(mymemberno, _Period, myplanno, myref);
    IF myref IS NULL THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `DiscountCents`,
            `AmountCents`, `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _MemberID, 'fee', NULL, myplanno, LEFT(IFNULL(_Name, ''), 80), 'training', _Period, _Cents, 0,
            _Cents, mytoday + INTERVAL IFNULL(_DueDays, 8) DAY, mytoday, 'HR01', myref, 'open', _ByUserID, LEFT(IFNULL(_ByName, ''), 101));
    SET _ChargeID = LAST_INSERT_ID();
    CALL `MemberCreditApply`(_MemberID, _ByUserID, LEFT(IFNULL(_ByName, ''), 101), mycredit);
    CALL `SlipsMakeForCharge`(_ChargeID, 0, _Slips, mywhy);
END $$

DELIMITER ;
