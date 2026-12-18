USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCreditApply`;
DELIMITER $$
CREATE PROCEDURE `MemberCreditApply`(
    IN  _MemberID INT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,      -- NULL = nobody (the daily job's auto-issue)
    IN  _ByName   VARCHAR(101),
    OUT _Applied  INT UNSIGNED       -- cents put on charges now
)
MyProc:BEGIN
    -- A CREDIT PAYS THE NEXT CHARGE BY ITSELF (PLAN §4.3 step 6: "an overpayment stays on the member as
    -- a credit and pays the next charge automatically"; task 14) -- THE one place. What the member has
    -- in credit (the view MemberCredits: an opening credit not yet used, a payment's amount not yet
    -- allocated) is put on the member's open charges (a fee or an opening debt, open or partly paid),
    -- THE OLDEST DUE FIRST, source by source (an opening credit first, then payments by date), as
    -- PaymentAllocations with Auto 1. Called INSIDE THE CALLER'S TRANSACTION wherever credit or a
    -- charge appears: a charge issued (ChargeRunIssueDo, ClubChargeIssueOne, FeeOpeningInsert), a
    -- payment made (PaymentMake) or undone (ClubPaymentUndo). Since it runs every time, a member's
    -- credit never sits beside an open charge. A charge paid in full this way gets no slip (the
    -- issuing procs call this BEFORE they make slips) and its queued mails are dropped.
    -- Internal: selects nothing. Safe inside a cursor loop (NOT FOUND does not leak).
    DECLARE myclub, mycharge, mypay, mycredit INT UNSIGNED DEFAULT 0;
    DECLARE myopen, myleft, myamt BIGINT DEFAULT 0;
    DECLARE myguard INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Applied = 0;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
        LEAVE MyProc;
    END IF;
    myloop: LOOP
        SET myguard = myguard + 1;
        IF myguard > 500 THEN
            LEAVE myloop;
        END IF;
        -- the oldest open charge
        SET mycharge = 0, myopen = 0;
        SELECT ch.`ChargeID`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED) INTO mycharge, myopen
            FROM `Charges` ch
            WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`
            ORDER BY ch.`DueDate`, ch.`ChargeID` LIMIT 1;
        IF IFNULL(mycharge, 0) = 0 OR myopen <= 0 THEN
            LEAVE myloop;
        END IF;
        -- the oldest source of credit: an opening credit not used up, then a payment not fully allocated
        SET mycredit = 0, mypay = 0, myleft = 0;
        SELECT ch.`ChargeID`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED) INTO mycredit, myleft
            FROM `Charges` ch
            WHERE ch.`MemberID` = _MemberID AND ch.`Kind` = 'opening_credit' AND ch.`Status` <> 'cancelled' AND ch.`AmountCents` > ch.`PaidCents`
            ORDER BY ch.`EntryDate`, ch.`ChargeID` LIMIT 1;
        IF IFNULL(mycredit, 0) = 0 THEN
            SET myleft = 0;
            SELECT x.`PaymentID`, x.`LeftCents` INTO mypay, myleft
                FROM (SELECT p.`PaymentID`, p.`PaidOn`,
                          CAST(p.`AmountCents` AS SIGNED) - CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a
                                                                         WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS SIGNED) AS `LeftCents`
                      FROM `Payments` p WHERE p.`MemberID` = _MemberID AND p.`Status` = 'active') x
                WHERE x.`LeftCents` > 0
                ORDER BY x.`PaidOn`, x.`PaymentID` LIMIT 1;
        END IF;
        IF IFNULL(mycredit, 0) = 0 AND IFNULL(mypay, 0) = 0 THEN
            LEAVE myloop;
        END IF;
        IF myleft <= 0 THEN
            LEAVE myloop;
        END IF;
        SET myamt = LEAST(myleft, myopen);
        INSERT INTO `PaymentAllocations` (`ClubID`, `MemberID`, `PaymentID`, `CreditChargeID`, `ChargeID`, `AmountCents`, `Auto`, `ByUserID`, `ByName`)
            VALUES (myclub, _MemberID, IF(mycredit > 0, NULL, mypay), IF(mycredit > 0, mycredit, NULL), mycharge, myamt, 1, _ByUserID, IFNULL(_ByName, ''));
        CALL `ChargePaidRecalc`(mycharge);
        IF mycredit > 0 THEN
            CALL `ChargePaidRecalc`(mycredit);
        END IF;
        SET _Applied = _Applied + myamt;
    END LOOP;
END $$

DELIMITER ;
