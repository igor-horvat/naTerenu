USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCreditSpend`;
DELIMITER $$
CREATE PROCEDURE `MemberCreditSpend`(
    IN  _MemberID INT UNSIGNED,
    IN  _ChargeID INT UNSIGNED,      -- 0 = the member's oldest open charges (MemberCreditApply); else ONLY this charge (task 77: a refund, a transfer)
    IN  _ByUserID INT UNSIGNED,      -- NULL = nobody (the daily job's auto-issue)
    IN  _ByName   VARCHAR(101),
    OUT _Applied  INT UNSIGNED       -- cents put on charges now
)
MyProc:BEGIN
    -- THE ONE PLACE A CREDIT IS SPENT (task 14's MemberCreditApply loop, moved here by task 77; internal, inside the caller's
    -- transaction). A member's credit is, oldest first: a live opening credit and a credit moved in from a brother or sister
    -- (Kind opening_credit | transfer_in: their PaidCents = what was used), then the active payments' unallocated rest. It is
    -- put on the oldest open charge (due date, then id) -- fees, opening debts, and a credit paid back or moved out (refund,
    -- transfer_out: paid at once when they are made; reopened only when a payment under them is undone) -- one allocation per
    -- (source, charge), until the credit or the charges run out.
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
        SET mycharge = 0, myopen = 0;
        SELECT ch.`ChargeID`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED) INTO mycharge, myopen
            FROM `Charges` ch
            WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('fee', 'opening', 'refund', 'transfer_out') AND ch.`Status` IN ('open', 'partly')
              AND ch.`AmountCents` > ch.`PaidCents` AND (IFNULL(_ChargeID, 0) = 0 OR ch.`ChargeID` = _ChargeID)
            ORDER BY ch.`DueDate`, ch.`ChargeID` LIMIT 1;
        IF IFNULL(mycharge, 0) = 0 OR myopen <= 0 THEN
            LEAVE myloop;
        END IF;
        SET mycredit = 0, mypay = 0, myleft = 0;
        SELECT ch.`ChargeID`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED) INTO mycredit, myleft
            FROM `Charges` ch
            WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('opening_credit', 'transfer_in') AND ch.`Status` <> 'cancelled' AND ch.`AmountCents` > ch.`PaidCents`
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
