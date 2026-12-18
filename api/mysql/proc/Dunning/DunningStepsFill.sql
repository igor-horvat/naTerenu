USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DunningStepsFill`;
DELIMITER $$
CREATE PROCEDURE `DunningStepsFill`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S REMINDER STEPS AS THEY HOLD NOW (PLAN §4.6 step 1, §9 question 22; task 15): its
    -- DunningSteps rows, and for a step without a row THE PLAN'S DEFAULT -- THE ONE PLACE THE DEFAULTS
    -- LIVE IN SQL (dunningRules.ts DUNNING_DEFAULTS is the twin; dunning.spec.ts compares them):
    --   before   on, -3 days (3 days before the due date), push + in-app
    --   after    on,  7 days after, push + e-mail with the slip
    --   warning  on, 21 days after ("opomena"), e-mail with the slip and the member card
    --   monthly  on, every 30 days after the warning, as the warning
    -- Internal (no caller check). Fills the TEMPORARY TABLE tmpDunningSteps (StepKey, Ord, Enabled,
    -- Days, Push, Email, WithSlip, WithCard, TextHr, TextEn: NULL = our template, Custom: the club has a
    -- row); the caller drops it.
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningSteps`;
    CREATE TEMPORARY TABLE `tmpDunningSteps` (
        `StepKey`  VARCHAR(8) COLLATE utf8mb4_unicode_ci NOT NULL PRIMARY KEY,
        `Ord`      TINYINT UNSIGNED NOT NULL,
        `Enabled`  TINYINT UNSIGNED NOT NULL,
        `Days`     SMALLINT NOT NULL,
        `Push`     TINYINT UNSIGNED NOT NULL,
        `Email`    TINYINT UNSIGNED NOT NULL,
        `WithSlip` TINYINT UNSIGNED NOT NULL,
        `WithCard` TINYINT UNSIGNED NOT NULL,
        `TextHr`   VARCHAR(600) COLLATE utf8mb4_unicode_ci NULL,
        `TextEn`   VARCHAR(600) COLLATE utf8mb4_unicode_ci NULL,
        `Custom`   TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
    INSERT INTO `tmpDunningSteps` (`StepKey`, `Ord`, `Enabled`, `Days`, `Push`, `Email`, `WithSlip`, `WithCard`, `TextHr`, `TextEn`, `Custom`)
        SELECT d.`StepKey`, d.`Ord`, IFNULL(s.`Enabled`, d.`Enabled`), IFNULL(s.`Days`, d.`Days`), IFNULL(s.`Push`, d.`Push`), IFNULL(s.`Email`, d.`Email`),
               IFNULL(s.`WithSlip`, d.`WithSlip`), IFNULL(s.`WithCard`, d.`WithCard`), s.`TextHr`, s.`TextEn`, IF(s.`ClubID` IS NULL, 0, 1)
        FROM (SELECT 'before' COLLATE utf8mb4_unicode_ci AS `StepKey`, 1 AS `Ord`, 1 AS `Enabled`, -3 AS `Days`, 1 AS `Push`, 0 AS `Email`, 0 AS `WithSlip`, 0 AS `WithCard`
              UNION ALL SELECT 'after',   2, 1,  7, 1, 1, 1, 0
              UNION ALL SELECT 'warning', 3, 1, 21, 0, 1, 1, 1
              UNION ALL SELECT 'monthly', 4, 1, 30, 0, 1, 1, 1) d
        LEFT JOIN `DunningSteps` s ON s.`ClubID` = _ClubID AND s.`StepKey` = d.`StepKey`;
END $$

DELIMITER ;
