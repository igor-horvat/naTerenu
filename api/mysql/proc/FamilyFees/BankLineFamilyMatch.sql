USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BankLineFamilyMatch`;
DELIMITER $$
CREATE PROCEDURE `BankLineFamilyMatch`(
    IN  _TransactionID INT UNSIGNED,
    IN  _ByUserID      INT UNSIGNED,
    IN  _ByName        VARCHAR(101),
    OUT _Status        VARCHAR(12)      -- matched | suggested | '' = no family slip of that number (the usual matching goes on)
)
MyProc:BEGIN
    -- A LINE WITH A FAMILY SLIP'S REFERENCE (task 77, PLAN §4.22 step 2; internal, from BankLineMatch): the slip found by the
    -- club and its number. EXACT -- nothing paid or changed since the slip was made, the amount is the slip's, AutoOff 0 -- is
    -- PAID WITH NO CLICK (BankLineFamilyPay). ANYTHING ELSE IS SUGGESTED with the split the treasurer sees before confirming:
    -- Why familyShort (less: the oldest due first) | familyOver (more: the rest a credit) | familyChanged (a charge was paid
    -- separately, partly, cancelled) | manualOnly (undone once: AutoOff); Suggestion { Family, Allocations [{ MemberID, ChargeID,
    -- AmountCents }], CreditCents, CreditMemberID, Why, Candidates [] }.
    DECLARE myclub, myslip, mycredit, mygroup INT UNSIGNED DEFAULT 0;
    DECLARE myamount, myslipcents BIGINT DEFAULT 0;
    DECLARE myfamilyno INT UNSIGNED DEFAULT 0;
    DECLARE myautooff, myexact TINYINT UNSIGNED DEFAULT 0;
    DECLARE mychanged INT UNSIGNED DEFAULT 0;
    DECLARE myrest BIGINT DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mywhy VARCHAR(16) DEFAULT '';
    DECLARE myjson JSON DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Status = '';
    SELECT t.`ClubID`, t.`AmountCents`, IFNULL(t.`RefFamilyNo`, 0), t.`AutoOff` INTO myclub, myamount, myfamilyno, myautooff
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    SELECT f.`FamilySlipID`, f.`AmountCents` INTO myslip, myslipcents FROM `FamilySlips` f WHERE f.`ClubID` = myclub AND f.`No` = myfamilyno LIMIT 1;
    IF IFNULL(myslip, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `FamilySplitFill`(myslip, myamount, 0, myrest, mycredit, myexact, mychanged);
    IF myexact = 1 AND myautooff = 0 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
        CALL `BankLineFamilyPay`(_TransactionID, 0, _ByUserID, _ByName, 1, mygroup, mycode);
        IF mycode = 0 THEN
            SET _Status = 'matched'; LEAVE MyProc;
        END IF;
        CALL `FamilySplitFill`(myslip, myamount, 0, myrest, mycredit, myexact, mychanged);
    END IF;
    SET mywhy = IF(mychanged > 0, 'familyChanged', IF(myamount < myslipcents, 'familyShort', IF(myamount > myslipcents, 'familyOver', 'manualOnly')));
    SET myjson = IFNULL((SELECT JSON_ARRAYAGG(JSON_OBJECT('MemberID', s.`MemberID`, 'ChargeID', s.`ChargeID`, 'AmountCents', s.`AmountCents`)) FROM `tmpFamilySplit` s), JSON_ARRAY());
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
    UPDATE `BankTransactions` SET `Status` = 'suggested', `MatchKind` = 'family', `SuggestMemberID` = NULLIF(mycredit, 0), `SuggestChargeID` = NULL,
           `Suggestion` = JSON_OBJECT('Family', myslip, 'Allocations', myjson, 'CreditCents', myrest, 'CreditMemberID', mycredit, 'Why', mywhy, 'Candidates', JSON_ARRAY())
        WHERE `TransactionID` = _TransactionID;
    SET _Status = 'suggested';
END $$

DELIMITER ;
