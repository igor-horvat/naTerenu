USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPlanCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubPlanCheck`(
    IN  _ClubID  INT UNSIGNED,
    IN  _Feature VARCHAR(30),          -- PlanFeatures.Feature
    OUT _Code    INT
)
MyProc:BEGIN
    -- MAY THE CLUB ENTER SOMETHING NEW IN THIS FEATURE (PLAN §5.1, §4.29; task 84)? PlanFeatures says which plan a feature belongs to,
    -- ClubEffectivePlanGet what the club holds now.
    --   0 yes | 117401 it belongs to Uprava | 117403 it belongs to Tereni | 118035 no such feature
    -- FOR WRITES ONLY: a feature outside the plan is READ-ONLY, so a read or an export never asks. The writers ask through
    -- ClubFeatureWriteCheck; what stays open is marked `plan-open:` in its own proc. Internal; selects nothing.
    DECLARE myneed VARCHAR(10) DEFAULT NULL;
    DECLARE myplan, mycourts TINYINT UNSIGNED DEFAULT 0;
    SET _Code = 0;
    SET myneed = (SELECT f.`Need` FROM `PlanFeatures` f WHERE f.`Feature` = _Feature);
    IF myneed IS NULL THEN
        SET _Code = 118035; LEAVE MyProc;
    END IF;
    IF myneed = 'free' THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubEffectivePlanGet`(_ClubID, myplan, mycourts);
    IF myneed = 'uprava' AND myplan < 2 THEN
        SET _Code = 117401;
    ELSEIF myneed = 'tereni' AND mycourts = 0 THEN
        SET _Code = 117403;
    END IF;
END $$

DELIMITER ;
