USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChargeReleaseToCredit`;
DELIMITER $$
CREATE PROCEDURE `ChargeReleaseToCredit`(
    IN  _ChargeID INT UNSIGNED,
    OUT _Released INT UNSIGNED       -- cents that were on the charge and are the member's credit again
)
MyProc:BEGIN
    -- WHAT WAS PAID OF A CHARGE BECOMES THE MEMBER'S CREDIT AGAIN (task 77; internal, inside the caller's transaction): every
    -- active allocation on the charge is undone (the rows stay), the charge's paid amount and status follow (ChargePaidRecalc),
    -- and so do the opening credits / credits moved in that paid it. The payments' rest grows by itself (MemberCredits). The
    -- caller cancels the charge (or splits it) and then calls MemberCreditApply: the credit pays the oldest open charges.
    -- CourtChargeDrop (task 71) does the same for a court charge before its own cancel.
    DECLARE mysrc INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Released = IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`ChargeID` = _ChargeID AND a.`Status` = 'active'), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpReleaseSrc`;
    CREATE TEMPORARY TABLE `tmpReleaseSrc` (`ChargeID` int UNSIGNED NOT NULL, PRIMARY KEY (`ChargeID`)) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpReleaseSrc` (`ChargeID`)
        SELECT a.`CreditChargeID` FROM `PaymentAllocations` a WHERE a.`ChargeID` = _ChargeID AND a.`Status` = 'active' AND a.`CreditChargeID` IS NOT NULL;
    UPDATE `PaymentAllocations` SET `Status` = 'undone', `UndoneAt` = UTC_TIMESTAMP() WHERE `ChargeID` = _ChargeID AND `Status` = 'active';
    CALL `ChargePaidRecalc`(_ChargeID);
    SET mysrc = IFNULL((SELECT MIN(s.`ChargeID`) FROM `tmpReleaseSrc` s), 0);
    WHILE mysrc > 0 DO
        CALL `ChargePaidRecalc`(mysrc);
        SET mysrc = IFNULL((SELECT MIN(s.`ChargeID`) FROM `tmpReleaseSrc` s WHERE s.`ChargeID` > mysrc), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpReleaseSrc`;
END $$

DELIMITER ;
