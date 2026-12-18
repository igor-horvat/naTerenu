USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeePlansGet`;
DELIMITER $$
CREATE PROCEDURE `ClubFeePlansGet`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _SeasonID INT UNSIGNED        -- 0 = every season
)
MyProc:BEGIN
    -- THE CLUB'S FEE PLANS (PLAN §4.3 step 1; task 12): THE TREASURER OR THE PRESIDENT. Each plan
    -- with its groups, how many current members it reaches now (through its groups and categories)
    -- and how many charges it has; the seasons and the groups to pick from; the club's run day and
    -- "issue automatically"; and the tax profile's switches (the fiscal notice).
    -- Codes: 117001 no such club / no role there | 117002 not the treasurer or the president.
    -- Sets: plans, seasons, groups, club.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myplain, mybooks, myfiscal TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubTaxSwitchesGet`(_ClubID, myplain, mybooks, myfiscal);
    SELECT 'plans' AS _set, p.`FeePlanID`, p.`SeasonID`, s.`Name` AS `SeasonName`, s.`IsCurrent`, p.`PlanNo`, p.`Name`, p.`IncomeType`, p.`AmountCents`,
        p.`Rhythm`, p.`Months`, p.`DueDay`, p.`OneOffDate`, p.`Categories`, p.`Active`, p.`Note`,
        IFNULL((SELECT GROUP_CONCAT(fg.`GroupID` ORDER BY fg.`GroupID` SEPARATOR ',') FROM `FeePlanGroups` fg WHERE fg.`FeePlanID` = p.`FeePlanID`), '') AS `GroupIDs`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `FeePlanGroups` fg INNER JOIN `ClubGroups` g ON g.`GroupID` = fg.`GroupID`
                WHERE fg.`FeePlanID` = p.`FeePlanID`), '') AS `Groups`,
        (SELECT COUNT(*) FROM `ClubMembers` m
            WHERE m.`ClubID` = p.`ClubID` AND m.`LeftDate` IS NULL
              AND (p.`Categories` <> '' OR EXISTS (SELECT 1 FROM `FeePlanGroups` fg WHERE fg.`FeePlanID` = p.`FeePlanID`))
              AND (p.`Categories` = '' OR FIND_IN_SET(m.`Category`, p.`Categories`) > 0)
              AND (NOT EXISTS (SELECT 1 FROM `FeePlanGroups` fg WHERE fg.`FeePlanID` = p.`FeePlanID`)
                   OR EXISTS (SELECT 1 FROM `FeePlanGroups` fg INNER JOIN `MemberGroups` mg ON mg.`GroupID` = fg.`GroupID`
                              WHERE fg.`FeePlanID` = p.`FeePlanID` AND mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL))) AS `Members`,
        (SELECT COUNT(*) FROM `Charges` ch WHERE ch.`FeePlanID` = p.`FeePlanID`) AS `Charges`
        FROM `FeePlans` p INNER JOIN `Seasons` s ON s.`SeasonID` = p.`SeasonID`
        WHERE p.`ClubID` = _ClubID AND (IFNULL(_SeasonID, 0) = 0 OR p.`SeasonID` = _SeasonID)
        ORDER BY s.`StartDate` DESC, p.`Active` DESC, p.`PlanNo`;
    SELECT 'seasons' AS _set, s.`SeasonID`, s.`Name`, s.`StartDate`, s.`EndDate`, s.`IsCurrent`
        FROM `Seasons` s WHERE s.`ClubID` = _ClubID ORDER BY s.`StartDate` DESC;
    SELECT 'groups' AS _set, g.`GroupID`, g.`SeasonID`, g.`Name`, g.`Active`
        FROM `ClubGroups` g WHERE g.`ClubID` = _ClubID ORDER BY g.`Name`;
    SELECT 'club' AS _set, c.`ClubID`, c.`Status`, c.`ChargeRunDay`, c.`AutoIssueCharges`, myplain AS `PlainCase`, myfiscal AS `FiscalNotice`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
