USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FeeRunCandidates`;
DELIMITER $$
CREATE PROCEDURE `FeeRunCandidates`(
    IN _ClubID INT UNSIGNED,
    IN _Period CHAR(6)
)
MyProc:BEGIN
    -- WHO IS CHARGED WHICH PLAN IN A PERIOD (PLAN §4.3 steps 1-3; task 12) -- THE one place; the
    -- draft reads its answer from the temporary table tmp_fee_cand (MemberID, FeePlanID), and
    -- tmp_fee_plans holds the plans that run in the period. Its twin: planRunsIn() and
    -- planReaches() in fees/feeRules.ts.
    --   1. THE PLANS THAT RUN: active, the period inside the plan's season, and by the rhythm --
    --      monthly: the month is one of Months ('' = every month); term: the month is one of
    --      Months; season: from Months' month (or the season's start) on; one_off: the month of
    --      OneOffDate.
    --   2. THE MEMBERS A PLAN REACHES: not left (A MEMBER WHO LEFT GETS NO NEW CHARGES), joined by
    --      the period's end, NOW in one of the plan's groups (when it names groups) and of one of
    --      its categories (when it names categories). A plan that names neither reaches nobody.
    --   3. "ANOTHER PLAN" (MemberFeeRules other_plan, holding in the period): the member loses the
    --      plan the rule names (every plan when it names none) and gets OtherPlanID, if that runs.
    --   4. ONE CHARGE PER (MEMBER, PLAN, PERIOD): a pair that has a live charge for the period is
    --      dropped -- for a season plan, a live charge in ANY period (once per season).
    -- Internal (the caller checked its caller); selects nothing.
    DECLARE myp INT UNSIGNED DEFAULT CAST(_Period AS UNSIGNED);
    DECLARE mymonth INT UNSIGNED DEFAULT CAST(_Period AS UNSIGNED) MOD 100;
    DECLARE mylast DATE DEFAULT LAST_DAY(STR_TO_DATE(CONCAT(_Period, '01'), '%Y%m%d'));
    DROP TEMPORARY TABLE IF EXISTS tmp_fee_plans;
    CREATE TEMPORARY TABLE tmp_fee_plans (`FeePlanID` INT UNSIGNED NOT NULL PRIMARY KEY, `PlanNo` INT UNSIGNED NOT NULL, `Season` TINYINT UNSIGNED NOT NULL) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS tmp_fee_cand;
    CREATE TEMPORARY TABLE tmp_fee_cand (`MemberID` INT UNSIGNED NOT NULL, `FeePlanID` INT UNSIGNED NOT NULL, PRIMARY KEY (`MemberID`, `FeePlanID`)) ENGINE=MEMORY;

    INSERT INTO tmp_fee_plans (`FeePlanID`, `PlanNo`, `Season`)
        SELECT p.`FeePlanID`, p.`PlanNo`, IF(p.`Rhythm` = 'season', 1, 0)
        FROM `FeePlans` p INNER JOIN `Seasons` s ON s.`SeasonID` = p.`SeasonID`
        WHERE p.`ClubID` = _ClubID AND p.`Active` = 1
          AND myp BETWEEN EXTRACT(YEAR_MONTH FROM s.`StartDate`) AND EXTRACT(YEAR_MONTH FROM s.`EndDate`)
          AND ((p.`Rhythm` = 'monthly' AND (p.`Months` = '' OR FIND_IN_SET(mymonth, p.`Months`) > 0))
            OR (p.`Rhythm` = 'term' AND FIND_IN_SET(mymonth, p.`Months`) > 0)
            OR (p.`Rhythm` = 'season' AND myp >= IF(p.`Months` = '' OR p.`Rhythm` <> 'season', EXTRACT(YEAR_MONTH FROM s.`StartDate`),
                    (YEAR(s.`StartDate`) + IF(CAST(SUBSTRING_INDEX(CONCAT(p.`Months`, ',0'), ',', 1) AS UNSIGNED) >= MONTH(s.`StartDate`), 0, 1)) * 100
                        + CAST(SUBSTRING_INDEX(CONCAT(p.`Months`, ',0'), ',', 1) AS UNSIGNED)))
            OR (p.`Rhythm` = 'one_off' AND p.`OneOffDate` IS NOT NULL AND EXTRACT(YEAR_MONTH FROM p.`OneOffDate`) = myp));

    INSERT IGNORE INTO tmp_fee_cand (`MemberID`, `FeePlanID`)
        SELECT m.`MemberID`, p.`FeePlanID`
        FROM tmp_fee_plans tp
        INNER JOIN `FeePlans` p ON p.`FeePlanID` = tp.`FeePlanID`
        INNER JOIN `ClubMembers` m ON m.`ClubID` = p.`ClubID`
        WHERE m.`LeftDate` IS NULL AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= mylast)
          AND (p.`Categories` <> '' OR EXISTS (SELECT 1 FROM `FeePlanGroups` fg WHERE fg.`FeePlanID` = p.`FeePlanID`))
          AND (p.`Categories` = '' OR FIND_IN_SET(m.`Category`, p.`Categories`) > 0)
          AND (NOT EXISTS (SELECT 1 FROM `FeePlanGroups` fg WHERE fg.`FeePlanID` = p.`FeePlanID`)
               OR EXISTS (SELECT 1 FROM `FeePlanGroups` fg INNER JOIN `MemberGroups` mg ON mg.`GroupID` = fg.`GroupID`
                          WHERE fg.`FeePlanID` = p.`FeePlanID` AND mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL));

    DELETE c FROM tmp_fee_cand c
        INNER JOIN `MemberFeeRules` r ON r.`MemberID` = c.`MemberID`
        WHERE r.`ClubID` = _ClubID AND r.`Kind` = 'other_plan' AND r.`EndedAt` IS NULL
          AND (r.`FeePlanID` IS NULL OR r.`FeePlanID` = c.`FeePlanID`)
          AND (r.`FromDate` IS NULL OR EXTRACT(YEAR_MONTH FROM r.`FromDate`) <= myp)
          AND (r.`ToDate` IS NULL OR EXTRACT(YEAR_MONTH FROM r.`ToDate`) >= myp);
    INSERT IGNORE INTO tmp_fee_cand (`MemberID`, `FeePlanID`)
        SELECT r.`MemberID`, r.`OtherPlanID`
        FROM `MemberFeeRules` r
        INNER JOIN tmp_fee_plans tp ON tp.`FeePlanID` = r.`OtherPlanID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        WHERE r.`ClubID` = _ClubID AND r.`Kind` = 'other_plan' AND r.`EndedAt` IS NULL
          AND m.`LeftDate` IS NULL AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= mylast)
          AND (r.`FromDate` IS NULL OR EXTRACT(YEAR_MONTH FROM r.`FromDate`) <= myp)
          AND (r.`ToDate` IS NULL OR EXTRACT(YEAR_MONTH FROM r.`ToDate`) >= myp);

    DELETE c FROM tmp_fee_cand c
        INNER JOIN tmp_fee_plans tp ON tp.`FeePlanID` = c.`FeePlanID`
        WHERE EXISTS (SELECT 1 FROM `Charges` ch
                      WHERE ch.`MemberID` = c.`MemberID` AND ch.`Kind` = 'fee' AND ch.`PlanNo` = tp.`PlanNo`
                        AND (ch.`Live` = 1 OR (ch.`Instalments` > 0 AND ch.`InstalmentNo` = 0))   -- task 77: split = issued
                        AND (tp.`Season` = 1 OR ch.`Period` = _Period));
END $$

DELIMITER ;
