USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySlipSets`;
DELIMITER $$
CREATE PROCEDURE `FamilySlipSets`(
    IN _FamilySlipID INT UNSIGNED
)
MyProc:BEGIN
    -- A FAMILY SLIP AS IT IS NOW (task 77; internal: FamilySlipMake / FamilySlipGet / FamilySlipRemake check the caller first).
    -- Sets: slip { FamilySlipID, ClubID, ClubName, ClubStatus, No, Period, Model, Reference, AmountCents (what it asks),
    --              OpenCents (its charges' open amounts now), Changed (how many charges are not as they were), State
    --              open | changed | paid | replaced | unavailable, RecipientName, RecipientStreet, RecipientCity, Iban, PayerName,
    --              CreatedAt, ReplacedByID, UsedAt },
    --       charges { ChargeID, MemberID, Name, Surname, PlanName, Period, DueDate, Reference, SlipCents (on the slip),
    --                 OpenCents (now), Status, Changed 0/1 } in the written order (oldest due first).
    -- THE STATE's twin is familyFeesRules.ts familySlipState().
    DECLARE myopen, mychanged BIGINT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT CAST(IFNULL(SUM(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0)), 0) AS SIGNED),
           CAST(IFNULL(SUM(IF(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) <> fc.`AmountCents`, 1, 0)), 0) AS SIGNED)
        INTO myopen, mychanged
        FROM `FamilySlipCharges` fc INNER JOIN `Charges` ch ON ch.`ChargeID` = fc.`ChargeID`
        WHERE fc.`FamilySlipID` = _FamilySlipID;
    SELECT 'slip' AS _set, f.`FamilySlipID`, f.`ClubID`, c.`ShortName` AS `ClubName`, CAST(c.`Status` AS CHAR(10)) AS `ClubStatus`, f.`No`, f.`Period`, f.`Model`,
        f.`Reference`, f.`AmountCents`, myopen AS `OpenCents`, mychanged AS `Changed`,
        CAST(IF(f.`ReplacedByID` IS NOT NULL, 'replaced', IF(myopen = 0, 'paid', IF(mychanged > 0, 'changed',
             IF(c.`Status` NOT IN ('active', 'paused') OR b.`Iban` IS NULL, 'unavailable', 'open')))) AS CHAR(12)) AS `State`,
        IF(IFNULL(b.`HolderName`, '') <> '', b.`HolderName`, c.`LegalName`) AS `RecipientName`,
        c.`Address` AS `RecipientStreet`, TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)) AS `RecipientCity`, b.`Iban`,
        f.`ByName` AS `PayerName`, f.`CreatedAt`, f.`ReplacedByID`, f.`UsedAt`
        FROM `FamilySlips` f
        INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID`
        LEFT JOIN `ClubBankAccounts` b ON b.`ClubID` = f.`ClubID` AND b.`IsDefault` = 1 AND b.`Active` = 1
        WHERE f.`FamilySlipID` = _FamilySlipID;
    SELECT 'charges' AS _set, ch.`ChargeID`, ch.`MemberID`, m.`Name`, m.`Surname`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`DueDate`, ch.`Reference`,
        fc.`AmountCents` AS `SlipCents`,
        CAST(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) AS UNSIGNED) AS `OpenCents`,
        CAST(ch.`Status` AS CHAR(12)) AS `Status`,
        IF(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) <> fc.`AmountCents`, 1, 0) AS `Changed`
        FROM `FamilySlipCharges` fc
        INNER JOIN `Charges` ch ON ch.`ChargeID` = fc.`ChargeID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        WHERE fc.`FamilySlipID` = _FamilySlipID
        ORDER BY ch.`DueDate`, ch.`ChargeID`;
END $$

DELIMITER ;
