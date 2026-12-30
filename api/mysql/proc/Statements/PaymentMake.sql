USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PaymentMake`;
DELIMITER $$
CREATE PROCEDURE `PaymentMake`(
    IN  _ClubID        INT UNSIGNED,
    IN  _MemberID      INT UNSIGNED,
    IN  _Method        VARCHAR(6),       -- bank | cash
    IN  _AmountCents   INT UNSIGNED,
    IN  _PaidOn        DATE,
    IN  _TransactionID INT UNSIGNED,     -- bank: the line; cash: NULL
    IN  _PayerName     VARCHAR(140),
    IN  _Note          VARCHAR(300),
    IN  _TakenByUserID INT UNSIGNED,     -- cash: who received it
    IN  _TakenByName   VARCHAR(101),
    IN  _Allocations   JSON,             -- [{ "ChargeID": n, "AmountCents": n }]; [] = none picked
    IN  _ByUserID      INT UNSIGNED,
    IN  _ByName        VARCHAR(101),
    IN  _GroupID       INT UNSIGNED,     -- task 77: the PaymentGroups row (NULL / 0 = a payment of its own): no confirmation number of its own
    OUT _PaymentID     INT UNSIGNED,
    OUT _Code          INT               -- 0 | 117641 the charges / amounts do not fit | 117618 the amount
)
MyProc:BEGIN
    -- THE ONE PLACE A PAYMENT IS MADE (PLAN §4.5 steps 3 and 5, §5.12; task 14): a bank line's
    -- (BankLinePay) or cash (ClubCashPaymentAdd), INSIDE THE CALLER'S TRANSACTION:
    --   1. the allocations are checked: each a fee or an opening debt OF THIS MEMBER, open or partly
    --      paid, more than zero and AT MOST WHAT IS STILL OPEN on it, no charge twice, together at
    --      most the payment's amount (117641 otherwise: nothing is written);
    --   2. the Payment (cash: the confirmation's number of the year, CashNumberNext 'confirmation',
    --      with no gaps), its allocations, each charge's paid amount and status (ChargePaidRecalc);
    --   3. WHAT IS LEFT IS THE MEMBER'S CREDIT, and the credit rule runs at once (MemberCreditApply:
    --      the rest pays the member's other open charges, oldest first; only what is still left stays);
    --   4. the treasury's hook (TreasuryPaymentHook 'made': task 22's entry).
    -- Internal: selects nothing; the caller checked its caller and holds the transaction.
    DECLARE mycount, mydistinct, myok INT UNSIGNED DEFAULT 0;
    DECLARE mysum BIGINT DEFAULT 0;
    DECLARE myno INT UNSIGNED DEFAULT NULL;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE myapplied INT UNSIGNED DEFAULT 0;
    DECLARE myalloc JSON DEFAULT IFNULL(_Allocations, JSON_ARRAY());
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _PaymentID = 0, _Code = 0;
    IF IFNULL(_AmountCents, 0) = 0 OR _AmountCents > 100000000 OR IFNULL(_Method, '') NOT IN ('bank', 'cash') OR _PaidOn IS NULL THEN
        SET _Code = 117618; LEAVE MyProc;
    END IF;
    IF JSON_TYPE(myalloc) <> 'ARRAY' THEN
        SET _Code = 117641; LEAVE MyProc;
    END IF;
    SELECT COUNT(*), COUNT(DISTINCT j.`ChargeID`), IFNULL(SUM(j.`AmountCents`), 0),
           IFNULL(SUM(IF(ch.`ChargeID` IS NOT NULL AND j.`AmountCents` > 0 AND j.`AmountCents` <= CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED), 1, 0)), 0)
        INTO mycount, mydistinct, mysum, myok
        FROM JSON_TABLE(myalloc, '$[*]' COLUMNS (
                `ChargeID`    INT UNSIGNED PATH '$.ChargeID' NULL ON EMPTY NULL ON ERROR,
                `AmountCents` BIGINT       PATH '$.AmountCents' NULL ON EMPTY NULL ON ERROR)) j
        LEFT JOIN `Charges` ch ON ch.`ChargeID` = j.`ChargeID` AND ch.`MemberID` = _MemberID AND ch.`ClubID` = _ClubID
                              AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly');
    IF mycount <> myok OR mycount <> mydistinct OR mysum > _AmountCents THEN
        SET _Code = 117641; LEAVE MyProc;
    END IF;
    IF _Method = 'cash' AND IFNULL(_GroupID, 0) = 0 THEN
        SET myyear = YEAR(_PaidOn);
        CALL `CashNumberNext`(_ClubID, myyear, 'confirmation', myno);
    END IF;
    INSERT INTO `Payments` (`ClubID`, `MemberID`, `Method`, `AmountCents`, `PaidOn`, `TransactionID`, `GroupID`, `PayerName`, `Note`, `TakenByUserID`, `TakenByName`,
            `ConfirmationYear`, `ConfirmationNo`, `CreatedByUserID`, `CreatedByName`)
        VALUES (_ClubID, _MemberID, _Method, _AmountCents, _PaidOn, NULLIF(_TransactionID, 0), NULLIF(_GroupID, 0), LEFT(IFNULL(_PayerName, ''), 140), LEFT(IFNULL(_Note, ''), 300),
            _TakenByUserID, IFNULL(_TakenByName, ''), myyear, myno, _ByUserID, IFNULL(_ByName, ''));
    SET _PaymentID = LAST_INSERT_ID();
    INSERT INTO `PaymentAllocations` (`ClubID`, `MemberID`, `PaymentID`, `ChargeID`, `AmountCents`, `Auto`, `ByUserID`, `ByName`)
        SELECT _ClubID, _MemberID, _PaymentID, j.`ChargeID`, j.`AmountCents`, 0, _ByUserID, IFNULL(_ByName, '')
        FROM JSON_TABLE(myalloc, '$[*]' COLUMNS (`ChargeID` INT UNSIGNED PATH '$.ChargeID', `AmountCents` BIGINT PATH '$.AmountCents')) j;
    UPDATE `Charges` ch
        INNER JOIN (SELECT a.`ChargeID`, SUM(a.`AmountCents`) AS `Paid` FROM `PaymentAllocations` a WHERE a.`Status` = 'active'
                        AND a.`ChargeID` IN (SELECT a2.`ChargeID` FROM `PaymentAllocations` a2 WHERE a2.`PaymentID` = _PaymentID)
                    GROUP BY a.`ChargeID`) x ON x.`ChargeID` = ch.`ChargeID`
        SET ch.`PaidCents` = x.`Paid`,
            ch.`Status` = CASE WHEN ch.`Status` IN ('cancelled', 'written_off') THEN ch.`Status`
                               WHEN x.`Paid` >= ch.`AmountCents` THEN 'paid' WHEN x.`Paid` > 0 THEN 'partly' ELSE 'open' END;
    UPDATE `Slips` s INNER JOIN `Charges` ch ON ch.`ChargeID` = s.`ChargeID`
        SET s.`MailState` = 'dropped'
        WHERE s.`MailState` = 'queued' AND ch.`Status` = 'paid'
          AND s.`ChargeID` IN (SELECT a.`ChargeID` FROM `PaymentAllocations` a WHERE a.`PaymentID` = _PaymentID);
    CALL `MemberCreditApply`(_MemberID, _ByUserID, _ByName, myapplied);
    CALL `TreasuryPaymentHook`(_PaymentID, 'made');
END $$

DELIMITER ;
