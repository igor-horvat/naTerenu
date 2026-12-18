USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeRunGet`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeRunGet`(
    IN _UserID INT UNSIGNED,
    IN _RunID  INT UNSIGNED
)
MyProc:BEGIN
    -- ONE CHARGE RUN, AS THE TREASURER OPENS IT (PLAN §4.3 step 3: "amounts, discounts, who is
    -- new, who left"; task 12): THE TREASURER OR THE PRESIDENT. The club comes from the run's row.
    --   lines   a line per member and plan: the plan's amount, the discount with the rules behind
    --           it, the amount, the due date, new / exempt / left out / corrected; for an issued
    --           run, the charge it became (its reference and status)
    --   gone    who had a charge of a monthly plan in the last charged period before this one and
    --           has no line here: left the club, or moved (out of the plan's groups)
    -- Codes: 117606 no such run of a club of yours | 117002.
    -- Sets: run, lines, gone.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myperiod, mybefore CHAR(6) DEFAULT '';
    SELECT r.`ClubID`, r.`Period` INTO myclub, myperiod FROM `ChargeRuns` r WHERE r.`RunID` = _RunID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117606 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117606 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SET mybefore = IFNULL((SELECT MAX(x.`Period`) FROM `Charges` x WHERE x.`ClubID` = myclub AND x.`Kind` = 'fee' AND x.`Live` = 1 AND x.`Period` < myperiod), '');
    SELECT 'run' AS _set, r.`RunID`, r.`ClubID`, r.`Period`, r.`Status`, r.`DraftedAt`, r.`DraftedByName`, IF(r.`DraftedByUserID` IS NULL, 1, 0) AS `ByJob`,
        r.`RefreshedAt`, r.`IssuedAt`, r.`IssuedByName`, r.`Auto`, r.`Lines`, r.`TotalCents`, mystatus AS `ClubStatus`
        FROM `ChargeRuns` r WHERE r.`RunID` = _RunID;
    SELECT 'lines' AS _set, l.`LineID`, l.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
        l.`FeePlanID`, p.`PlanNo`, p.`Name` AS `PlanName`, p.`IncomeType`, l.`BaseCents`, l.`DiscountCents`, l.`AmountCents`, l.`DueDate`, l.`Rules`,
        l.`Exempt`, l.`IsNew`, l.`Skip`, l.`Edited`, ch.`ChargeID`, ch.`Reference`, ch.`Status` AS `ChargeStatus`
        FROM `ChargeRunLines` l
        INNER JOIN `ClubMembers` m ON m.`MemberID` = l.`MemberID`
        INNER JOIN `FeePlans` p ON p.`FeePlanID` = l.`FeePlanID`
        LEFT JOIN `Charges` ch ON ch.`RunID` = l.`RunID` AND ch.`MemberID` = l.`MemberID` AND ch.`FeePlanID` = l.`FeePlanID`
        WHERE l.`RunID` = _RunID
        ORDER BY p.`PlanNo`, m.`Surname`, m.`Name`, m.`MemberNo`;
    SELECT 'gone' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, ch.`PlanName`, ch.`Period` AS `LastPeriod`,
        IF(m.`LeftDate` IS NOT NULL, 'left', 'moved') AS `Why`
        FROM `Charges` ch
        INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        INNER JOIN `FeePlans` p ON p.`FeePlanID` = ch.`FeePlanID` AND p.`Rhythm` = 'monthly'
        WHERE ch.`ClubID` = myclub AND ch.`Kind` = 'fee' AND ch.`Live` = 1 AND mybefore <> '' AND ch.`Period` = mybefore
          AND NOT EXISTS (SELECT 1 FROM `ChargeRunLines` l WHERE l.`RunID` = _RunID AND l.`MemberID` = ch.`MemberID` AND l.`FeePlanID` = ch.`FeePlanID`)
          AND NOT EXISTS (SELECT 1 FROM `Charges` c2 WHERE c2.`MemberID` = ch.`MemberID` AND c2.`PlanNo` = ch.`PlanNo` AND c2.`Period` = myperiod AND c2.`Live` = 1)
        ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`
        LIMIT 500;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
