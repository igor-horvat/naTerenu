USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubPlanSet`;
DELIMITER $$
CREATE PROCEDURE `AdminClubPlanSet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _PlanID      TINYINT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN sets what a club is on paper (free / uprava): a club pays us by invoice,
    -- outside the app. What it may use is ClubEffectivePlanGet's answer. Audited ('club.plan').
    -- Codes: 115203 | 117001 | 117402 no such plan.
    -- Sets: club { ClubID, PlanID }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID) THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ClubPlans` p WHERE p.`PlanID` = _PlanID) THEN
        SELECT 117402 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Clubs` SET `PlanID` = _PlanID WHERE `ClubID` = _ClubID;
    SELECT 'club' AS _set, _ClubID AS `ClubID`, _PlanID AS `PlanID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
