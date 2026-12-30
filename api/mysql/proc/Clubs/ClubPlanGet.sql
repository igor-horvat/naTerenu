USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPlanGet`;
DELIMITER $$
CREATE PROCEDURE `ClubPlanGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- The club's plan, FOR THE PRESIDENT AND THE TREASURER (task 84): what it is on paper, what it may use now (ClubEffectivePlanGet)
    -- and whether that is the free beta or the free days. ClubSubscriptionGet says the rest.
    -- Codes: 117001 no such club / no role there | 117002 another role.
    -- Sets: plan { PlanID, PlanKey, PlanName, EffectivePlanID, EffectivePlanKey, IsBeta, MaxMembers, EffectiveCourts }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myeff, mycourts TINYINT UNSIGNED DEFAULT 1;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubEffectivePlanGet`(_ClubID, myeff, mycourts);
    SELECT 'plan' AS _set, c.`PlanID`, p.`PlanKey`, p.`PlanName`, myeff AS `EffectivePlanID`,
        e.`PlanKey` AS `EffectivePlanKey`, IF(myeff <> c.`PlanID`, 1, 0) AS `IsBeta`, e.`MaxMembers`, mycourts AS `EffectiveCourts`
        FROM `Clubs` c
        INNER JOIN `ClubPlans` p ON p.`PlanID` = c.`PlanID`
        INNER JOIN `ClubPlans` e ON e.`PlanID` = myeff
        WHERE c.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
