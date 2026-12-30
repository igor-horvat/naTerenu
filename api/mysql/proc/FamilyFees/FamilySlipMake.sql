USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySlipMake`;
DELIMITER $$
CREATE PROCEDURE `FamilySlipMake`(
    IN _UserID  INT UNSIGNED,
    IN _Charges JSON                  -- [ChargeID, ...]: open charges of members the caller pays for, in one club
)
MyProc:BEGIN
    -- ONE SLIP FOR THE FAMILY (zajednička uplatnica; PLAN §4.22 step 1; task 77): a payer picks open charges of several members
    -- of ONE club and gets one amount, one reference (HR01 0-<YYYYMM>-<No><K>) and one HUB-3A barcode. THE CHARGES KEEP THEIR
    -- OWN REFERENCES AND SLIPS. Only the maker sees it (FamilySlipGet). POST /fees/mine/family-slips.
    -- Codes: 118161 the charges (2-30, open, one club) | 118162 a member not yours to pay for (403) | 118164 | 117010.
    -- Sets: FamilySlipSets' slip, charges.
    DECLARE myclub, myslip INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('FamilySlipMake: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF IFNULL(_UserID, 0) = 0 OR _Charges IS NULL OR JSON_TYPE(_Charges) <> 'ARRAY' THEN
        SELECT 118161 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
    CREATE TEMPORARY TABLE `tmpFamPick` (`ChargeID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpFamPick` (`ChargeID`)
        SELECT j.`ChargeID` FROM JSON_TABLE(_Charges, '$[*]' COLUMNS (`ChargeID` INT UNSIGNED PATH '$' NULL ON EMPTY NULL ON ERROR)) j
        WHERE j.`ChargeID` IS NOT NULL;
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
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamPick`;
    CALL `FamilySlipSets`(myslip);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
