USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeatureSet`;
DELIMITER $$
CREATE PROCEDURE `ClubFeatureSet`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _Feature VARCHAR(30),
    IN _Enabled TINYINT UNSIGNED
)
MyProc:BEGIN
    -- THE PRESIDENT SWITCHES A FEATURE OFF OR ON AGAIN (task 69, PLAN §4.17; the console's Postavke kluba > Moduli; audited
    -- by the API as 'club.feature'). Only a feature the club is OFFERED (an active section of a kind that offers it); one
    -- that is not built yet may be switched too, so it comes off when its task builds it.
    -- Codes: 117001 | 117002 not the president | 117003 closed | 117004 paused | 118035 no such feature | 118036 not
    --        offered to this club.
    -- Sets: feature { Feature, Task, Offered, Enabled, IsOn, Before } (Before = the switch as it was).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myoffered TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mybefore TINYINT UNSIGNED DEFAULT 1;
    DECLARE myfeature VARCHAR(30) DEFAULT LEFT(TRIM(IFNULL(_Feature, '')), 30);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeaturesGet`(_ClubID);
    SELECT f.`Offered`, f.`Enabled` INTO myoffered, mybefore FROM `tmpClubFeatures` f WHERE f.`Feature` = myfeature LIMIT 1;
    IF myoffered IS NULL THEN
        SELECT 118035 AS exit_code; LEAVE MyProc;
    END IF;
    IF myoffered = 0 THEN
        SELECT 118036 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `ClubFeatureSwitches` (`ClubID`, `Feature`, `Enabled`)
        VALUES (_ClubID, myfeature, IF(IFNULL(_Enabled, 1) = 0, 0, 1))
        ON DUPLICATE KEY UPDATE `Enabled` = VALUES(`Enabled`);
    CALL `ClubFeaturesGet`(_ClubID);
    SELECT 'feature' AS _set, f.`Feature`, f.`Task`, f.`Offered`, f.`Enabled`, f.`IsOn`, mybefore AS `Before`
        FROM `tmpClubFeatures` f WHERE f.`Feature` = myfeature;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
