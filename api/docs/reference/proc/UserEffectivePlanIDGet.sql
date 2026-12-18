USE `weAndMe`;
DROP PROCEDURE IF EXISTS `UserEffectivePlanIDGet`;
DELIMITER $$
CREATE PROCEDURE `UserEffectivePlanIDGet`(
    IN  _UserID    INT UNSIGNED,
    OUT _EffPlanID TINYINT UNSIGNED
)
MyProc:BEGIN
    -- Resolves a user's effective plan.
    --
    -- Normally "read UserSubscription.PlanID". It is a procedure so a trial or a promo
    -- can be laid over it without touching the callers -- every limit check goes
    -- through here: ModuleQuotaCheck, UserEffectiveModulesGet, UserModulesGet,
    -- UserModuleSet, and the member cap in HouseholdInviteCreate / InviteAccept /
    -- JoinByCode / JoinRequestDecide.
    --
    -- THE FREE BETA (DB 25, devel-PLAN 3B.1). While AppConfig beta_all_free is on, a
    -- Free account (PlanID 1) resolves as Family (PlanID 2): every module, no member
    -- limit. Nothing is written -- UserSubscription still says Free, selections are
    -- kept -- so switching it off brings Free's 3 modules / 4 members straight back.
    -- Read here, in SQL, rather than in the API, so every app build follows it. A paid
    -- plan is never touched. The app's own free month (3B.2) goes in the same place.
    DECLARE mybetaflag VARCHAR(200) DEFAULT NULL;

    SET _EffPlanID = 1;

    INSERT IGNORE INTO `UserSubscription` (`UserID`, `PlanID`) VALUES (_UserID, 1);

    SELECT us.`PlanID` INTO _EffPlanID
        FROM `UserSubscription` us
        WHERE us.`UserID` = _UserID
        LIMIT 1;

    IF _EffPlanID = 1 THEN
        -- The same truthy values RuntimeFlagsService.asBool accepts.
        SELECT `ConfigValue` INTO mybetaflag
            FROM `AppConfig` WHERE `ConfigKey` = 'beta_all_free' LIMIT 1;
        IF LOWER(TRIM(IFNULL(mybetaflag, ''))) IN ('1', 'true', 'yes', 'on') THEN
            SET _EffPlanID = 2;
        END IF;
    END IF;
END $$
DELIMITER ;
