USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FeeMemberPlanAmount`;
DELIMITER $$
CREATE PROCEDURE `FeeMemberPlanAmount`(
    IN  _MemberID  INT UNSIGNED,
    IN  _FeePlanID INT UNSIGNED,
    IN  _Period    CHAR(6),
    OUT _Base      INT UNSIGNED,     -- the plan's amount
    OUT _Discount  INT UNSIGNED,     -- what the member's rules take off
    OUT _Amount    INT UNSIGNED,     -- what is charged
    OUT _Exempt    TINYINT UNSIGNED, -- 1 = an exemption holds: nothing is charged
    OUT _Rules     JSON              -- the rules that were applied: [{ Kind, Reason, Percent, AmountCents }] or NULL
)
MyProc:BEGIN
    -- WHAT ONE MEMBER PAYS FOR ONE PLAN IN ONE PERIOD (PLAN §4.3 step 2; task 12) -- THE one place
    -- the discounts and exemptions are applied (the draft, and a charge issued by hand); its twin
    -- is chargeAmount() in fees/feeRules.ts (jest holds the two together). The member's rules that
    -- are not ended, are about this plan or about every plan, and hold in the period's month:
    --   an exemption        nothing is charged
    --   discounts           the percents are ADDED (at most 100) and taken off the plan's amount,
    --                       rounded half up to a cent; then the amounts in cents; never below zero
    -- "Another plan" is not an amount: FeeRunCandidates decides which plans a member has.
    -- Internal: selects nothing; every read is an aggregate, so nothing here can miss.
    DECLARE myex, mypct, myoff BIGINT DEFAULT 0;
    DECLARE myp INT UNSIGNED DEFAULT CAST(_Period AS UNSIGNED);
    SET _Base = IFNULL((SELECT p.`AmountCents` FROM `FeePlans` p WHERE p.`FeePlanID` = _FeePlanID LIMIT 1), 0);
    SELECT IFNULL(SUM(r.`Kind` = 'exempt'), 0), LEAST(100, IFNULL(SUM(IF(r.`Kind` = 'discount', r.`Percent`, 0)), 0)),
           IFNULL(SUM(IF(r.`Kind` = 'discount', r.`AmountCents`, 0)), 0),
           JSON_ARRAYAGG(JSON_OBJECT('Kind', r.`Kind`, 'Reason', r.`Reason`, 'Percent', r.`Percent`, 'AmountCents', r.`AmountCents`))
        INTO myex, mypct, myoff, _Rules
        FROM `MemberFeeRules` r
        WHERE r.`MemberID` = _MemberID AND r.`EndedAt` IS NULL AND r.`Kind` IN ('discount', 'exempt')
          AND (r.`FeePlanID` IS NULL OR r.`FeePlanID` = _FeePlanID)
          AND (r.`FromDate` IS NULL OR EXTRACT(YEAR_MONTH FROM r.`FromDate`) <= myp)
          AND (r.`ToDate` IS NULL OR EXTRACT(YEAR_MONTH FROM r.`ToDate`) >= myp);
    SET _Exempt = IF(myex > 0, 1, 0);
    SET _Discount = IF(myex > 0, _Base, LEAST(_Base, (_Base * mypct + 50) DIV 100 + myoff));
    SET _Amount = _Base - _Discount;
END $$

DELIMITER ;
