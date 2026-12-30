USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubEffectivePlanGet`;
DELIMITER $$
CREATE PROCEDURE `ClubEffectivePlanGet`(
    IN  _ClubID    INT UNSIGNED,
    OUT _EffPlanID TINYINT UNSIGNED,   -- 1 free | 2 uprava: what the club may WRITE now
    OUT _EffCourts TINYINT UNSIGNED    -- 1 = the add-on Tereni too
)
MyProc:BEGIN
    -- WHAT A CLUB MAY USE NOW -- THE ONE GATE (PLAN §5.1, §4.29; task 84): the view ClubCover's EffPlanID and EffCourts. The free beta
    -- (AppConfig beta_all_free: everything for everybody, nothing written, so switched off the club's own state is back), the free days,
    -- a pilot's year and the days of patience are all in that view and nowhere else.
    -- Asked by ClubPlanCheck, ClubPlanGet and ClubSubscriptionGet. No such club = the free plan. Internal; selects nothing.
    SET _EffPlanID = IFNULL((SELECT v.`EffPlanID` FROM `ClubCover` v WHERE v.`ClubID` = _ClubID), 1);
    SET _EffCourts = IFNULL((SELECT v.`EffCourts` FROM `ClubCover` v WHERE v.`ClubID` = _ClubID), 0);
END $$

DELIMITER ;
