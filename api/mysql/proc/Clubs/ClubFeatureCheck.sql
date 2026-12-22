USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeatureCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubFeatureCheck`(
    IN  _ClubID  INT UNSIGNED,
    IN  _Feature VARCHAR(30),
    OUT _Code    INT
)
MyProc:BEGIN
    -- INTERNAL (task 69, PLAN §4.17): MAY THIS CLUB USE THE FEATURE NOW? For the procs of tasks 70-74 (the courts, the
    -- booking, the prices, the lessons, the ladder, the tournaments): each calls it after its role check, so a typed
    -- address or an old client cannot use a feature the club is not offered, has switched off, or that is not built.
    -- _Code: 0 = on | 118035 no such feature | 118036 not offered to this club (no active section of a kind that offers
    -- it) | 118037 offered, but switched off by the president or not built yet.
    DECLARE myoffered TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myon TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubFeaturesGet`(_ClubID);
    SELECT f.`Offered`, f.`IsOn` INTO myoffered, myon FROM `tmpClubFeatures` f WHERE f.`Feature` = _Feature LIMIT 1;
    SET _Code = IF(myoffered IS NULL, 118035, IF(myoffered = 0, 118036, IF(myon = 0, 118037, 0)));
END $$

DELIMITER ;
