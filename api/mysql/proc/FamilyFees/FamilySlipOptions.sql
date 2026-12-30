USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySlipOptions`;
DELIMITER $$
CREATE PROCEDURE `FamilySlipOptions`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- WHAT A PAYER MAY PUT ON A FAMILY SLIP, AND THEIR SLIPS (task 77): every open charge a slip can be paid for now, of the
    -- members the caller may pay for (MemberFeesMine's rule: own, full guardian, a helper as the named payer; clubs active or
    -- paused), by club; and the caller's own family slips that are not replaced (the newest 10). GET /fees/mine/family-slips.
    -- Sets: charges { ChargeID, ClubID, ClubName, MemberID, Name, Surname, Kind, PlanName, Period, DueDate, OpenCents, Reference },
    --       slips { FamilySlipID, ClubID, ClubName, Reference, AmountCents, OpenCents, Changed, Charges, State, CreatedAt }.
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpMyFeeMembers`;
    CREATE TEMPORARY TABLE `tmpMyFeeMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpMyFeeMembers` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN (
            SELECT p.`PersonID`, 'own' AS `Level` FROM `Persons` p WHERE p.`UserID` = _UserID
            UNION ALL
            SELECT g.`ChildPersonID`, g.`Level` FROM `Guardians` g
                WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
                  AND NOT EXISTS (SELECT 1 FROM `Persons` o WHERE o.`PersonID` = g.`ChildPersonID` AND o.`UserID` = _UserID)
        ) x ON x.`PersonID` = m.`PersonID`
        WHERE IFNULL(_UserID, 0) > 0
          AND (x.`Level` IN ('own', 'full') OR (x.`Level` = 'helper' AND m.`PayerUserID` = _UserID));
    SELECT 'charges' AS _set, sc.`ChargeID`, sc.`ClubID`, sc.`ClubName`, sc.`MemberID`, sc.`MemberName` AS `Name`, sc.`MemberSurname` AS `Surname`, sc.`Kind`,
        sc.`PlanName`, sc.`Period`, sc.`DueDate`, sc.`OpenCents`, sc.`Reference`
        FROM `SlipCharges` sc INNER JOIN `tmpMyFeeMembers` t ON t.`MemberID` = sc.`MemberID`
        WHERE sc.`SlipState` = 'open' AND sc.`OpenCents` > 0
        ORDER BY sc.`ClubName`, sc.`ClubID`, sc.`DueDate`, sc.`ChargeID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMyFeeMembers`;
    SELECT 'slips' AS _set, x.`FamilySlipID`, x.`ClubID`, x.`ClubName`, x.`Reference`, x.`AmountCents`, x.`OpenCents`, x.`Changed`, x.`Charges`,
        CAST(IF(x.`OpenCents` = 0, 'paid', IF(x.`Changed` > 0, 'changed', 'open')) AS CHAR(12)) AS `State`, x.`CreatedAt`
        FROM (SELECT f.`FamilySlipID`, f.`ClubID`, c.`ShortName` AS `ClubName`, f.`Reference`, f.`AmountCents`, f.`CreatedAt`,
                  CAST(IFNULL(SUM(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0)), 0) AS SIGNED) AS `OpenCents`,
                  CAST(IFNULL(SUM(IF(IF(ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) <> fc.`AmountCents`, 1, 0)), 0) AS SIGNED) AS `Changed`,
                  COUNT(fc.`ChargeID`) AS `Charges`
              FROM `FamilySlips` f
              INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID`
              INNER JOIN `FamilySlipCharges` fc ON fc.`FamilySlipID` = f.`FamilySlipID`
              INNER JOIN `Charges` ch ON ch.`ChargeID` = fc.`ChargeID`
              WHERE f.`ByUserID` = _UserID AND IFNULL(_UserID, 0) > 0 AND f.`ReplacedByID` IS NULL
              GROUP BY f.`FamilySlipID`, f.`ClubID`, c.`ShortName`, f.`Reference`, f.`AmountCents`, f.`CreatedAt`) x
        ORDER BY x.`FamilySlipID` DESC
        LIMIT 10;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
