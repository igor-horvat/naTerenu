USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDunningStepsSave`;
DELIMITER $$
CREATE PROCEDURE `ClubDunningStepsSave`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Steps  JSON               -- [{ StepKey, Enabled, Days, Push, Email, WithSlip, WithCard, TextHr, TextEn }] (null / '' text = our template)
)
MyProc:BEGIN
    -- THE CLUB'S REMINDER STEPS (PLAN §4.6 step 1; task 15): THE TREASURER OR THE PRESIDENT; then the status
    -- guard. The controller checks the steps first (dunningRules.ts checkSteps: the ranges, the order, a channel
    -- for every step that is on, the texts' placeholders) and audits the save (dunning.settings); this checks the
    -- ranges again: before -14..-1, after 1..60, warning 2..120 and later than after, monthly 7..90 (days apart).
    -- A step that is not in _Steps keeps its row (or its default). A text equal to '' is stored as NULL: our
    -- template again.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117662 the steps are not valid.
    -- Sets: steps (as DunningStepsFill fills them now).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mybad INT DEFAULT 0;
    DECLARE myafter, mywarning SMALLINT DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubDunningStepsSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117662 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Steps IS NULL OR JSON_TYPE(_Steps) <> 'ARRAY' OR JSON_LENGTH(_Steps) = 0 THEN
        SELECT 117662 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningSave`;
    CREATE TEMPORARY TABLE `tmpDunningSave` (
        `StepKey` VARCHAR(8) COLLATE utf8mb4_unicode_ci NOT NULL PRIMARY KEY, `Enabled` TINYINT UNSIGNED NOT NULL, `Days` SMALLINT NOT NULL,
        `Push` TINYINT UNSIGNED NOT NULL, `Email` TINYINT UNSIGNED NOT NULL, `WithSlip` TINYINT UNSIGNED NOT NULL, `WithCard` TINYINT UNSIGNED NOT NULL,
        `TextHr` VARCHAR(600) COLLATE utf8mb4_unicode_ci NULL, `TextEn` VARCHAR(600) COLLATE utf8mb4_unicode_ci NULL
    ) ENGINE=InnoDB;
    INSERT INTO `tmpDunningSave`
        SELECT j.`StepKey` COLLATE utf8mb4_unicode_ci, IF(IFNULL(j.`Enabled`, 0) = 1, 1, 0), IFNULL(j.`Days`, 0), IF(IFNULL(j.`Push`, 0) = 1, 1, 0),
               IF(IFNULL(j.`Email`, 0) = 1, 1, 0), IF(IFNULL(j.`WithSlip`, 0) = 1, 1, 0), IF(IFNULL(j.`WithCard`, 0) = 1, 1, 0),
               NULLIF(TRIM(j.`TextHr`), ''), NULLIF(TRIM(j.`TextEn`), '')
        FROM JSON_TABLE(_Steps, '$[*]' COLUMNS (
            `StepKey` VARCHAR(8) PATH '$.StepKey', `Enabled` INT PATH '$.Enabled', `Days` INT PATH '$.Days', `Push` INT PATH '$.Push',
            `Email` INT PATH '$.Email', `WithSlip` INT PATH '$.WithSlip', `WithCard` INT PATH '$.WithCard',
            `TextHr` VARCHAR(600) PATH '$.TextHr', `TextEn` VARCHAR(600) PATH '$.TextEn')) j;
    -- the ranges, and a channel for a step that is on
    SET mybad = (SELECT COUNT(*) FROM `tmpDunningSave` s
        WHERE s.`StepKey` NOT IN ('before', 'after', 'warning', 'monthly')
           OR (s.`StepKey` = 'before' AND (s.`Days` < -14 OR s.`Days` > -1))
           OR (s.`StepKey` = 'after' AND (s.`Days` < 1 OR s.`Days` > 60))
           OR (s.`StepKey` = 'warning' AND (s.`Days` < 2 OR s.`Days` > 120))
           OR (s.`StepKey` = 'monthly' AND (s.`Days` < 7 OR s.`Days` > 90))
           OR (s.`Enabled` = 1 AND s.`Push` = 0 AND s.`Email` = 0));
    -- the order: the warning comes after the "after" reminder (as they will hold once saved)
    CALL `DunningStepsFill`(_ClubID);
    SET myafter = IFNULL((SELECT s.`Days` FROM `tmpDunningSave` s WHERE s.`StepKey` = 'after'), (SELECT d.`Days` FROM `tmpDunningSteps` d WHERE d.`StepKey` = 'after'));
    SET mywarning = IFNULL((SELECT s.`Days` FROM `tmpDunningSave` s WHERE s.`StepKey` = 'warning'), (SELECT d.`Days` FROM `tmpDunningSteps` d WHERE d.`StepKey` = 'warning'));
    IF mybad > 0 OR mywarning <= myafter THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpDunningSave`;
        DROP TEMPORARY TABLE IF EXISTS `tmpDunningSteps`;
        SELECT 117662 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    INSERT INTO `DunningSteps` (`ClubID`, `StepKey`, `Enabled`, `Days`, `Push`, `Email`, `WithSlip`, `WithCard`, `TextHr`, `TextEn`, `UpdatedByUserID`, `UpdatedByName`)
        SELECT _ClubID, s.`StepKey`, s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard`, s.`TextHr`, s.`TextEn`, _UserID, myname
        FROM `tmpDunningSave` s
        ON DUPLICATE KEY UPDATE `Enabled` = VALUES(`Enabled`), `Days` = VALUES(`Days`), `Push` = VALUES(`Push`), `Email` = VALUES(`Email`),
            `WithSlip` = VALUES(`WithSlip`), `WithCard` = VALUES(`WithCard`), `TextHr` = VALUES(`TextHr`), `TextEn` = VALUES(`TextEn`),
            `UpdatedByUserID` = VALUES(`UpdatedByUserID`), `UpdatedByName` = VALUES(`UpdatedByName`), `DateLC` = CURRENT_TIMESTAMP;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningSave`;
    CALL `DunningStepsFill`(_ClubID);
    SELECT 'steps' AS _set, s.`StepKey`, s.`Ord`, s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard`, s.`TextHr`, s.`TextEn`, s.`Custom`
        FROM `tmpDunningSteps` s ORDER BY s.`Ord`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningSteps`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
