USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeeRulesList`;
DELIMITER $$
CREATE PROCEDURE `ClubFeeRulesList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Ended  TINYINT UNSIGNED      -- 1 = with the ended ones
)
MyProc:BEGIN
    -- EVERY MEMBER'S DISCOUNT, EXEMPTION AND "ANOTHER PLAN" IN THE CLUB (PLAN §4.3 step 2; task 12):
    -- THE TREASURER OR THE PRESIDENT.
    -- Codes: 117001 | 117002.
    -- Sets: rules.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'rules' AS _set, r.`RuleID`, r.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`,
        r.`Kind`, r.`FeePlanID`, p.`Name` AS `PlanName`, p.`PlanNo`, r.`Percent`, r.`AmountCents`, r.`Reason`, r.`ReasonText`, r.`FromDate`, r.`ToDate`,
        r.`OtherPlanID`, o.`Name` AS `OtherPlanName`, r.`ByName`, r.`CreatedAt`, r.`EndedAt`
        FROM `MemberFeeRules` r
        INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        LEFT JOIN `FeePlans` p ON p.`FeePlanID` = r.`FeePlanID`
        LEFT JOIN `FeePlans` o ON o.`FeePlanID` = r.`OtherPlanID`
        WHERE r.`ClubID` = _ClubID AND (IFNULL(_Ended, 0) = 1 OR r.`EndedAt` IS NULL)
        ORDER BY (r.`EndedAt` IS NULL) DESC, m.`Surname`, m.`Name`, r.`RuleID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
