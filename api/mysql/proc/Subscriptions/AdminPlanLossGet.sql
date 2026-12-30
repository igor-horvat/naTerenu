USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminPlanLossGet`;
DELIMITER $$
CREATE PROCEDURE `AdminPlanLossGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _Today       DATE,
    IN _Day         DATE            -- the day the switch is planned for; NULL = today
)
MyProc:BEGIN
    -- BEFORE beta_all_free IS TURNED OFF (task 84, PLAN §4.29): which clubs would lose what on _Day, whether each was told at least 30 days
    -- before it, and whether the switch would be let through that day. Our admin only (115203).
    -- Sets: loss [{ ClubID, ShortName, ClubStatus, LosesUprava, LosesCourts, Uses, ToldOn, FromDay, IsTold }], switch { Day, BetaAllFree, Clubs, NotTold, MayTurnOff }.
    DECLARE mycode INT DEFAULT 0;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `PlanLossFill`(GREATEST(IFNULL(_Day, _Today), _Today));
    SELECT 'loss' AS _set, t.`ClubID`, c.`ShortName`, c.`City`, c.`Status` AS `ClubStatus`, t.`LosesUprava`, t.`LosesCourts`, t.`Uses`,
           DATE_FORMAT(t.`ToldOn`, '%Y-%m-%d') AS `ToldOn`, DATE_FORMAT(t.`FromDay`, '%Y-%m-%d') AS `FromDay`, t.`IsTold`
        FROM `tmpPlanLoss` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` ORDER BY t.`IsTold`, c.`ShortName`, t.`ClubID`;
    SELECT 'switch' AS _set, DATE_FORMAT(GREATEST(IFNULL(_Day, _Today), _Today), '%Y-%m-%d') AS `Day`, IFNULL((SELECT IF(LOWER(TRIM(g.`ConfigValue`)) IN ('1', 'true', 'yes', 'on'), 1, 0) FROM `AppConfig` g
                                     WHERE g.`ConfigKey` = 'beta_all_free'), 0) AS `BetaAllFree`,
           COUNT(*) AS `Clubs`, IFNULL(SUM(t.`IsTold` = 0), 0) AS `NotTold`, IF(IFNULL(SUM(t.`IsTold` = 0), 0) = 0, 1, 0) AS `MayTurnOff`
        FROM `tmpPlanLoss` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpPlanLoss`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
