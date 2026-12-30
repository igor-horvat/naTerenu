USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySlipRemake`;
DELIMITER $$
CREATE PROCEDURE `FamilySlipRemake`(
    IN _UserID       INT UNSIGNED,
    IN _FamilySlipID INT UNSIGNED
)
MyProc:BEGIN
    -- MAKE A FAMILY SLIP AGAIN (task 77, PLAN §4.22 step 1: "if one is paid separately, the family slip says so and is made
    -- again"): a new slip with the old one's charges THAT ARE STILL OPEN, at their open amounts now; the old one is replaced. The
    -- caller is checked again as for a new one (FamilyPickCheck). POST /fees/mine/family-slips/:id/remake.
    -- Codes: 118163 not found / not yours (403) | 118184 fewer than two charges still open (pay the one left by its own slip)
    --        | 118162 | 118164 | 117010. Sets: FamilySlipSets' slip, charges (of the new one).
    DECLARE myclub, myslip INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('FamilySlipRemake: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF NOT EXISTS (SELECT 1 FROM `FamilySlips` f WHERE f.`FamilySlipID` = _FamilySlipID AND f.`ByUserID` = _UserID AND IFNULL(_UserID, 0) > 0) THEN
        SELECT 118163 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
    CREATE TEMPORARY TABLE `tmpFamPick` (`ChargeID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpFamPick` (`ChargeID`)
        SELECT fc.`ChargeID` FROM `FamilySlipCharges` fc INNER JOIN `SlipCharges` sc ON sc.`ChargeID` = fc.`ChargeID`
        WHERE fc.`FamilySlipID` = _FamilySlipID AND sc.`SlipState` = 'open' AND sc.`OpenCents` > 0;
    IF (SELECT COUNT(*) FROM `tmpFamPick`) < 2 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
        SELECT 118184 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `FamilyPickCheck`(_UserID, myclub, mycode);
    IF mycode <> 0 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `FamilySlipCreate`(_UserID, myclub, myslip, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `FamilySlips` SET `ReplacedByID` = myslip, `ReplacedAt` = NOW() WHERE `FamilySlipID` = _FamilySlipID AND `ReplacedByID` IS NULL;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
    CALL `FamilySlipSets`(myslip);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
