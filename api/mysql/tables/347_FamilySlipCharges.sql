USE `naTerenu`;

-- WHAT A FAMILY SLIP PAYS (PLAN §4.22 step 1; task 77): its charges, each with the member it is of and THE OPEN AMOUNT IT HAD WHEN THE
-- SLIP WAS MADE (the slip's amount is their sum). A charge whose open amount is no longer this one (paid separately, partly paid,
-- cancelled) makes the slip "changed" (FamilySlipGet). The order a payment that is not exact is put on them is not this table's: it
-- is the written one, THE OLDEST DUE FIRST (due date, then the charge's id: FamilySplitDefault, its twin familyFeesRules.ts
-- splitFamily).
-- Written by FamilySlipMake / FamilySlipRemake only; never changed.
CREATE TABLE IF NOT EXISTS `FamilySlipCharges` (
    `FamilySlipID`     int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`FamilySlipID`, `ChargeID`),
    KEY `IX_FamilySlipCharges_Charge` (`ChargeID`),
    KEY `IX_FamilySlipCharges_Member` (`MemberID`),
    CONSTRAINT `FK_FamilySlipCharges_FamilySlips`
        FOREIGN KEY (`FamilySlipID`) REFERENCES `FamilySlips` (`FamilySlipID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_FamilySlipCharges_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
