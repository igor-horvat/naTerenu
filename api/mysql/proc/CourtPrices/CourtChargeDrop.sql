USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtChargeDrop`;
DELIMITER $$
CREATE PROCEDURE `CourtChargeDrop`(
    IN _ChargeID INT UNSIGNED,
    IN _Reason   VARCHAR(300),
    IN _ByUserID INT UNSIGNED,
    IN _ByName   VARCHAR(101)
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 step 13): A COURT CHARGE GOES, inside the caller's transaction -- a booking cancelled in time, the
    -- late rule's part instead of the whole, a no-show taken back. Only a live court charge (IncomeType 'court', open, partly paid or
    -- paid); a cancelled or written-off one stays as it is. WHAT WAS PAID ON IT IS NOT LOST: its active allocations are released
    -- (Status 'undone': the money is the payment's unallocated rest again -- the member's credit -- or the opening credit's), the
    -- charge is cancelled WITH ITS REASON and who (as ClubChargeStatusSet), its queued slip mails are dropped, and the credit pays the
    -- member's next open charge at once (MemberCreditApply). The treasury entry of a payment stays: the money did come in.
    -- Task 72: A PRIVATE LESSON'S CHARGE goes the same way (LessonPlayerBill, LessonCancel, LessonPackCancel): IncomeType 'training'
    -- with no fee plan and P3 from the courts' numbers (9001..9999: LessonChargeMake); a fee plan's 'training' charge is never one.
    -- Task 74: A TOURNAMENT ENTRY FEE too (TournamentEntryWithdraw, TournamentEventStatusSet 'cancelled'): IncomeType 'event_fee' with no
    -- fee plan and P3 9001..9999 (TournamentChargeMake); a fee plan's 'event_fee' charge is never one.
    -- Selects nothing.
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(12) DEFAULT NULL;
    DECLARE mytype VARCHAR(12) DEFAULT '';
    DECLARE myfeeplan INT UNSIGNED DEFAULT NULL;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mycredit INT UNSIGNED DEFAULT 0;
    DECLARE mysrc INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT ch.`MemberID`, ch.`Status`, ch.`IncomeType`, ch.`FeePlanID`, ch.`PlanNo` INTO mymember, mystatus, mytype, myfeeplan, myplanno
        FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1;
    IF mystatus IS NULL OR mystatus NOT IN ('open', 'partly', 'paid')
       OR NOT (mytype = 'court' OR (mytype IN ('training', 'event_fee') AND myfeeplan IS NULL AND myplanno BETWEEN 9001 AND 9999)) THEN
        LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtDropSrc`;
    CREATE TEMPORARY TABLE `tmpCourtDropSrc` (`ChargeID` int UNSIGNED NOT NULL, PRIMARY KEY (`ChargeID`)) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpCourtDropSrc` (`ChargeID`)
        SELECT a.`CreditChargeID` FROM `PaymentAllocations` a WHERE a.`ChargeID` = _ChargeID AND a.`Status` = 'active' AND a.`CreditChargeID` IS NOT NULL;
    UPDATE `PaymentAllocations` SET `Status` = 'undone', `UndoneAt` = UTC_TIMESTAMP() WHERE `ChargeID` = _ChargeID AND `Status` = 'active';
    CALL `ChargePaidRecalc`(_ChargeID);
    -- an opening credit that paid it has that much unused again
    SET mysrc = IFNULL((SELECT MIN(s.`ChargeID`) FROM `tmpCourtDropSrc` s), 0);
    WHILE mysrc > 0 DO
        CALL `ChargePaidRecalc`(mysrc);
        SET mysrc = IFNULL((SELECT MIN(s.`ChargeID`) FROM `tmpCourtDropSrc` s WHERE s.`ChargeID` > mysrc), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtDropSrc`;
    UPDATE `Charges` SET `Status` = 'cancelled', `Reason` = LEFT(IFNULL(_Reason, ''), 300), `StatusByUserID` = _ByUserID,
            `StatusByName` = LEFT(IFNULL(_ByName, ''), 101), `StatusAt` = NOW()
        WHERE `ChargeID` = _ChargeID;
    UPDATE `Slips` SET `MailState` = 'dropped' WHERE `ChargeID` = _ChargeID AND `MailState` = 'queued';
    CALL `MemberCreditApply`(mymember, _ByUserID, LEFT(IFNULL(_ByName, ''), 101), mycredit);
END $$

DELIMITER ;
