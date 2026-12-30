USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChargePaidRecalc`;
DELIMITER $$
CREATE PROCEDURE `ChargePaidRecalc`(
    IN _ChargeID INT UNSIGNED
)
MyProc:BEGIN
    -- A CHARGE'S PAID AMOUNT IS THE SUM OF ITS ACTIVE ALLOCATIONS (PLAN §4.3 step 4, §4.5 step 3;
    -- task 14) -- THE one place PaidCents and the paid status move, called after every allocation
    -- made or undone, INSIDE THE CALLER'S TRANSACTION:
    --   a fee or an opening debt   PaidCents = what was put on it; Status open | partly | paid by
    --                              it (a cancelled or written-off charge keeps its status: a written
    --                              off charge's card line is what was paid before)
    --   an opening credit          PaidCents = how much of it was USED (its allocations as a
    --                              source); its status stays
    -- A charge that is now paid: its slip mails still queued are dropped (the link says "Plaćeno").
    -- Internal: selects nothing.
    DECLARE mykind VARCHAR(16) DEFAULT '';
    DECLARE mypaid BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET mykind = IFNULL((SELECT ch.`Kind` FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1), '');
    IF mykind = '' THEN
        LEAVE MyProc;
    END IF;
    IF mykind IN ('opening_credit', 'transfer_in') THEN
        SET mypaid = IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`CreditChargeID` = _ChargeID AND a.`Status` = 'active'), 0);
        UPDATE `Charges` SET `PaidCents` = mypaid WHERE `ChargeID` = _ChargeID;
        LEAVE MyProc;
    END IF;
    SET mypaid = IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`ChargeID` = _ChargeID AND a.`Status` = 'active'), 0);
    UPDATE `Charges` SET `PaidCents` = mypaid,
           `Status` = CASE WHEN `Status` IN ('cancelled', 'written_off') THEN `Status`
                           WHEN mypaid >= `AmountCents` THEN 'paid'
                           WHEN mypaid > 0 THEN 'partly'
                           ELSE 'open' END
        WHERE `ChargeID` = _ChargeID;
    UPDATE `Slips` s INNER JOIN `Charges` ch ON ch.`ChargeID` = s.`ChargeID`
        SET s.`MailState` = 'dropped'
        WHERE s.`ChargeID` = _ChargeID AND s.`MailState` = 'queued' AND ch.`Status` = 'paid';
END $$

DELIMITER ;
