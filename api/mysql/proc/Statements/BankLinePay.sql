USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BankLinePay`;
DELIMITER $$
CREATE PROCEDURE `BankLinePay`(
    IN  _TransactionID INT UNSIGNED,
    IN  _MemberID      INT UNSIGNED,
    IN  _Allocations   JSON,
    IN  _Kind          VARCHAR(8),       -- exact | member | hint | name | manual
    IN  _ByUserID      INT UNSIGNED,
    IN  _ByName        VARCHAR(101),
    IN  _Auto          TINYINT UNSIGNED, -- 1 = the exact match, no click (nobody decided)
    OUT _PaymentID     INT UNSIGNED,
    OUT _Code          INT               -- 0 | 117636 the line is not open for that | 117637 not a member of that club | PaymentMake's
)
MyProc:BEGIN
    -- A BANK LINE BECOMES A MEMBER'S PAYMENT (PLAN §4.5 step 3; task 14): an incoming line that is
    -- suggested or unmatched, for a member of the line's club -> PaymentMake (the line's amount, its
    -- booking day, the payer as printed), the line `matched` with its payment, and the payer
    -- remembered for that member (PayerHintLearn). Called by BankLineMatch (the exact match, no click)
    -- and by the treasurer's ClubBankLineAccept / ClubBankLineAssign, INSIDE THEIR TRANSACTION.
    -- Internal: selects nothing.
    DECLARE myclub, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mystatus VARCHAR(12) DEFAULT '';
    DECLARE myamount INT UNSIGNED DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE myparty VARCHAR(140) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _PaymentID = 0, _Code = 0;
    SELECT t.`ClubID`, t.`Direction`, t.`Status`, t.`AmountCents`, t.`BookingDate`, t.`PartyName`
        INTO myclub, mydir, mystatus, myamount, myday, myparty
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1 FOR UPDATE;
    IF IFNULL(myclub, 0) = 0 OR mydir <> 'in' OR mystatus NOT IN ('suggested', 'unmatched') THEN
        SET _Code = 117636; LEAVE MyProc;
    END IF;
    SET mymemberclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF mymemberclub <> myclub THEN
        SET _Code = 117637; LEAVE MyProc;
    END IF;
    CALL `PaymentMake`(myclub, _MemberID, 'bank', myamount, myday, _TransactionID, myparty, '', NULL, '', _Allocations, _ByUserID, _ByName, NULL, _PaymentID, _Code);
    IF _Code <> 0 THEN
        LEAVE MyProc;
    END IF;
    UPDATE `BankTransactions` SET `Status` = 'matched', `MatchKind` = IF(IFNULL(_Kind, '') IN ('exact', 'member', 'hint', 'name', 'manual'), _Kind, 'manual'),
           `PaymentID` = _PaymentID, `SuggestMemberID` = _MemberID,
           `DecidedByUserID` = IF(IFNULL(_Auto, 0) = 1, NULL, _ByUserID), `DecidedByName` = IF(IFNULL(_Auto, 0) = 1, '', IFNULL(_ByName, '')), `DecidedAt` = NOW()
        WHERE `TransactionID` = _TransactionID;
    CALL `PayerHintLearn`(_TransactionID, _MemberID);
END $$

DELIMITER ;
