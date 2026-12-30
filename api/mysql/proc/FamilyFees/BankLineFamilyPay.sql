USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BankLineFamilyPay`;
DELIMITER $$
CREATE PROCEDURE `BankLineFamilyPay`(
    IN  _TransactionID  INT UNSIGNED,
    IN  _CreditMemberID INT UNSIGNED,   -- 0 = the default (the member of the slip's oldest charge)
    IN  _ByUserID       INT UNSIGNED,
    IN  _ByName         VARCHAR(101),
    IN  _Auto           TINYINT UNSIGNED, -- 1 = the exact match, no click (nobody decided)
    OUT _GroupID        INT UNSIGNED,
    OUT _Code           INT             -- 0 | 117636 the line is not open for that | 118165 no family slip of that number | PaymentGroupMake's
)
MyProc:BEGIN
    -- A BANK LINE WITH A FAMILY REFERENCE PAYS ITS CHARGES (task 77, PLAN §4.22 step 2; internal, inside the caller's transaction):
    -- the line locked, its family slip, the split worked out NOW (FamilySplitFill: oldest due first, the rest one member's credit),
    -- one group of payments (PaymentGroupMake), the line matched with MatchKind 'family' (PaymentID = the group's first payment).
    -- No payer hint is learnt: one account paying for several members would only make the hints ambiguous.
    DECLARE myclub, myslip, mycredit INT UNSIGNED DEFAULT 0;
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mystatus VARCHAR(12) DEFAULT '';
    DECLARE myamount INT UNSIGNED DEFAULT 0;
    DECLARE myfamilyno INT UNSIGNED DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE myparty VARCHAR(140) DEFAULT '';
    DECLARE myrest BIGINT DEFAULT 0;
    DECLARE myexact TINYINT UNSIGNED DEFAULT 0;
    DECLARE mychanged INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _GroupID = 0, _Code = 0;
    SELECT t.`ClubID`, t.`Direction`, t.`Status`, t.`AmountCents`, t.`BookingDate`, t.`PartyName`, IFNULL(t.`RefFamilyNo`, 0)
        INTO myclub, mydir, mystatus, myamount, myday, myparty, myfamilyno
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1 FOR UPDATE;
    IF IFNULL(myclub, 0) = 0 OR mydir <> 'in' OR mystatus NOT IN ('suggested', 'unmatched') THEN
        SET _Code = 117636; LEAVE MyProc;
    END IF;
    SET myslip = IFNULL((SELECT f.`FamilySlipID` FROM `FamilySlips` f WHERE f.`ClubID` = myclub AND f.`No` = myfamilyno LIMIT 1), 0);
    IF myslip = 0 THEN
        SET _Code = 118165; LEAVE MyProc;
    END IF;
    CALL `FamilySplitFill`(myslip, myamount, _CreditMemberID, myrest, mycredit, myexact, mychanged);
    CALL `PaymentGroupMake`(myclub, 'bank', myamount, myday, _TransactionID, myslip, mycredit, myrest, myparty, '', NULL, '', _ByUserID, _ByName, _GroupID, _Code);
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
    IF _Code <> 0 THEN
        LEAVE MyProc;
    END IF;
    UPDATE `BankTransactions` SET `Status` = 'matched', `MatchKind` = 'family',
           `PaymentID` = (SELECT MIN(p.`PaymentID`) FROM `Payments` p WHERE p.`GroupID` = _GroupID), `PaymentGroupID` = _GroupID,
           `SuggestMemberID` = NULLIF(mycredit, 0), `SuggestChargeID` = NULL,
           `DecidedByUserID` = IF(IFNULL(_Auto, 0) = 1, NULL, _ByUserID), `DecidedByName` = IF(IFNULL(_Auto, 0) = 1, '', IFNULL(_ByName, '')), `DecidedAt` = NOW()
        WHERE `TransactionID` = _TransactionID;
END $$

DELIMITER ;
