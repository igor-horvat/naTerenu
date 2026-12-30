USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySlipCreate`;
DELIMITER $$
CREATE PROCEDURE `FamilySlipCreate`(
    IN  _UserID       INT UNSIGNED,
    IN  _ClubID       INT UNSIGNED,
    OUT _FamilySlipID INT UNSIGNED,
    OUT _Code         INT              -- 0 | 118164 the reference does not fit
)
MyProc:BEGIN
    -- THE ONE PLACE A FAMILY SLIP IS WRITTEN (task 77; internal, inside the caller's transaction): reads tmpFamPick (ChargeID) --
    -- checked by the caller: open charges a slip can be made for, of members the caller may pay for, of _ClubID. Under the club's
    -- row lock: the next number from 10000, the reference, the charges with their open amounts NOW, the amount = their sum; the
    -- caller's earlier slips of that club that share a charge with it are REPLACED by it (one live family slip per charge and payer).
    DECLARE myno INT UNSIGNED DEFAULT 0;
    DECLARE myperiod CHAR(6) DEFAULT DATE_FORMAT(CURDATE(), '%Y%m');
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _FamilySlipID = 0, _Code = 0;
    SELECT c.`ClubID` INTO mylock FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
    SET myno = GREATEST(10000, IFNULL((SELECT MAX(f.`No`) FROM `FamilySlips` f WHERE f.`ClubID` = _ClubID), 9999) + 1);
    CALL `FamilyReference`(myno, myperiod, myref);
    IF myref IS NULL THEN
        SET _Code = 118164; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    INSERT INTO `FamilySlips` (`ClubID`, `No`, `Period`, `Reference`, `AmountCents`, `ByUserID`, `ByName`)
        VALUES (_ClubID, myno, myperiod, myref, 0, _UserID, IFNULL(myname, ''));
    SET _FamilySlipID = LAST_INSERT_ID();
    INSERT INTO `FamilySlipCharges` (`FamilySlipID`, `ChargeID`, `MemberID`, `AmountCents`)
        SELECT _FamilySlipID, ch.`ChargeID`, ch.`MemberID`, ch.`AmountCents` - ch.`PaidCents`
        FROM `tmpFamPick` t INNER JOIN `Charges` ch ON ch.`ChargeID` = t.`ChargeID`;
    UPDATE `FamilySlips` f SET f.`AmountCents` = IFNULL((SELECT SUM(fc.`AmountCents`) FROM `FamilySlipCharges` fc WHERE fc.`FamilySlipID` = _FamilySlipID), 0)
        WHERE f.`FamilySlipID` = _FamilySlipID;
    UPDATE `FamilySlips` f SET f.`ReplacedByID` = _FamilySlipID, f.`ReplacedAt` = NOW()
        WHERE f.`ClubID` = _ClubID AND f.`ByUserID` = _UserID AND f.`ReplacedByID` IS NULL AND f.`FamilySlipID` <> _FamilySlipID
          AND EXISTS (SELECT 1 FROM `FamilySlipCharges` o INNER JOIN `FamilySlipCharges` n ON n.`ChargeID` = o.`ChargeID` AND n.`FamilySlipID` = _FamilySlipID
                      WHERE o.`FamilySlipID` = f.`FamilySlipID`);
END $$

DELIMITER ;
