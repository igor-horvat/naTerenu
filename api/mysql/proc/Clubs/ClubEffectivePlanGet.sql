USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubEffectivePlanGet`;
DELIMITER $$
CREATE PROCEDURE `ClubEffectivePlanGet`(
    IN  _ClubID    INT UNSIGNED,
    OUT _EffPlanID TINYINT UNSIGNED
)
MyProc:BEGIN
    -- A CLUB'S EFFECTIVE PLAN -- THE ONE GATE (PLAN §5.1; ported from weAndMe: UserEffectivePlanIDGet, per
    -- club). Normally "read Clubs.PlanID". It is a procedure so the free beta, a trial or a
    -- promo is laid over it without touching the callers: every limit check goes through here
    -- (ClubPlanCheck, ClubPlanGet).
    --
    -- EVERYTHING IS FREE UNTIL THE PAID LAUNCH: while AppConfig beta_all_free is on, a free
    -- club (PlanID 1) resolves as Uprava (PlanID 2). Nothing is written -- Clubs.PlanID still
    -- says free -- so switching it off brings the free plan straight back. Read here, in SQL,
    -- so every app build follows it. Switched on the console's System page (PUT /admin/flags).
    -- Internal: selects nothing.
    DECLARE mybetaflag VARCHAR(200) DEFAULT NULL;
    SET _EffPlanID = 1;
    SELECT c.`PlanID` INTO _EffPlanID FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    SET _EffPlanID = IFNULL(_EffPlanID, 1);
    IF _EffPlanID = 1 THEN
        -- The same truthy values RuntimeFlagsService.asBool accepts.
        SELECT `ConfigValue` INTO mybetaflag FROM `AppConfig` WHERE `ConfigKey` = 'beta_all_free' LIMIT 1;
        IF LOWER(TRIM(IFNULL(mybetaflag, ''))) IN ('1', 'true', 'yes', 'on') THEN
            SET _EffPlanID = 2;
        END IF;
    END IF;
END $$

DELIMITER ;
