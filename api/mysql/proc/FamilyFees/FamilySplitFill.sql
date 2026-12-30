USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySplitFill`;
DELIMITER $$
CREATE PROCEDURE `FamilySplitFill`(
    IN  _FamilySlipID   INT UNSIGNED,
    IN  _AmountCents    BIGINT,
    IN  _CreditMemberID INT UNSIGNED,  -- whose credit the rest is; 0 or not one of the slip's members = the default
    OUT _CreditCents    BIGINT,
    OUT _CreditMember   INT UNSIGNED,
    OUT _Exact          TINYINT UNSIGNED,
    OUT _Changed        INT UNSIGNED
)
MyProc:BEGIN
    -- HOW A PAYMENT WITH A FAMILY REFERENCE IS SPLIT (task 77, PLAN §4.22 step 2; internal): THE WRITTEN ORDER -- the slip's
    -- charges that are still open, THE OLDEST DUE FIRST (due date, then the charge's id), each up to what is open on it NOW; what
    -- is left over is ONE member's credit: the one picked (a member of the slip), else the member of the slip's oldest charge.
    -- _Exact = nothing changed since the slip was made and the amount is the slip's: only then is it paid with no click.
    -- Fills tmpFamilySplit (Ord, MemberID, ChargeID, OpenCents, AmountCents > 0). Its twin is familyFeesRules.ts splitFamily().
    DECLARE myn, myord INT UNSIGNED DEFAULT 0;
    DECLARE myleft, myopen, mytake, myslipcents BIGINT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _CreditCents = 0, _CreditMember = 0, _Exact = 0, _Changed = 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
    CREATE TEMPORARY TABLE `tmpFamilySplit` (`Ord` INT UNSIGNED NOT NULL PRIMARY KEY, `MemberID` INT UNSIGNED NOT NULL, `ChargeID` INT UNSIGNED NOT NULL,
        `OpenCents` BIGINT NOT NULL, `AmountCents` BIGINT NOT NULL DEFAULT 0) ENGINE=MEMORY;
    INSERT INTO `tmpFamilySplit` (`Ord`, `MemberID`, `ChargeID`, `OpenCents`)
        SELECT ROW_NUMBER() OVER (ORDER BY ch.`DueDate`, ch.`ChargeID`), ch.`MemberID`, ch.`ChargeID`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED)
        FROM `FamilySlipCharges` fc INNER JOIN `Charges` ch ON ch.`ChargeID` = fc.`ChargeID`
        WHERE fc.`FamilySlipID` = _FamilySlipID AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`;
    SET myn = IFNULL((SELECT COUNT(*) FROM `tmpFamilySplit`), 0);
    SET myleft = GREATEST(IFNULL(_AmountCents, 0), 0), myord = 1;
    WHILE myord <= myn AND myleft > 0 DO
        SET myopen = IFNULL((SELECT s.`OpenCents` FROM `tmpFamilySplit` s WHERE s.`Ord` = myord), 0);
        SET mytake = LEAST(myopen, myleft);
        UPDATE `tmpFamilySplit` SET `AmountCents` = mytake WHERE `Ord` = myord;
        SET myleft = myleft - mytake, myord = myord + 1;
    END WHILE;
    DELETE FROM `tmpFamilySplit` WHERE `AmountCents` <= 0;
    SET _CreditCents = myleft;
    IF IFNULL(_CreditMemberID, 0) > 0 AND EXISTS (SELECT 1 FROM `FamilySlipCharges` fc WHERE fc.`FamilySlipID` = _FamilySlipID AND fc.`MemberID` = _CreditMemberID) THEN
        SET _CreditMember = _CreditMemberID;
    ELSE
        SET _CreditMember = IFNULL((SELECT ch.`MemberID` FROM `FamilySlipCharges` fc INNER JOIN `Charges` ch ON ch.`ChargeID` = fc.`ChargeID`
                                    WHERE fc.`FamilySlipID` = _FamilySlipID ORDER BY ch.`DueDate`, ch.`ChargeID` LIMIT 1), 0);
    END IF;
    SET _Changed = IFNULL((SELECT SUM(IF(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) <> fc.`AmountCents`, 1, 0))
                           FROM `FamilySlipCharges` fc INNER JOIN `Charges` ch ON ch.`ChargeID` = fc.`ChargeID` WHERE fc.`FamilySlipID` = _FamilySlipID), 0);
    SET myslipcents = IFNULL((SELECT f.`AmountCents` FROM `FamilySlips` f WHERE f.`FamilySlipID` = _FamilySlipID), -1);
    SET _Exact = IF(_Changed = 0 AND myslipcents = IFNULL(_AmountCents, 0) AND myslipcents > 0, 1, 0);
END $$

DELIMITER ;
