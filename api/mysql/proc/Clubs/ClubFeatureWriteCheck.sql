USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeatureWriteCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubFeatureWriteCheck`(
    IN  _ClubID  INT UNSIGNED,
    IN  _Feature VARCHAR(30),          -- PlanFeatures.Feature
    OUT _Code    INT
)
MyProc:BEGIN
    -- MAY SOMETHING NEW BE ENTERED IN A FEATURE OF UPRAVA OR TERENI (PLAN §4.29; task 84): the club's status first (ClubWriteCheck:
    -- 117001, 117003, 117004), then its plan (ClubPlanCheck: 117401, 117403). A writer of such a feature calls THIS where another writer
    -- calls ClubWriteCheck. A writer that calls ClubWriteCheck there on purpose says why with a line `plan-open: withdraw | called |
    -- child | law` (checked by subscriptions.spec.ts). Internal; selects nothing.
    CALL `ClubWriteCheck`(_ClubID, _Code);
    IF _Code = 0 THEN
        CALL `ClubPlanCheck`(_ClubID, _Feature, _Code);
    END IF;
END $$

DELIMITER ;
