USE `naTerenu`;

-- A DRAFT'S LINES (PLAN §4.3 step 3; task 12): one per (member, plan) of the run's period, worked
-- out by ChargeRunDraftDo -- the plan's amount (BaseCents), what the member's rules take off
-- (DiscountCents; `Rules` = which: [{ Kind, Reason, Percent, AmountCents }]) and what is left
-- (AmountCents). The treasurer corrects a line (the amount, the due date) or leaves it out (Skip):
-- such a line is `Edited` and a refresh keeps it. `Exempt` lines and lines of 0 are shown and never
-- issued. `IsNew` = the member has no earlier charge of that plan. The lines stay with an issued
-- run as what was decided; the debt itself is Charges.
CREATE TABLE IF NOT EXISTS `ChargeRunLines` (
    `LineID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `RunID`            int(11) UNSIGNED NOT NULL,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `FeePlanID`        int(11) UNSIGNED NOT NULL,
    `BaseCents`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DiscountCents`    int(11) UNSIGNED NOT NULL DEFAULT '0',
    `AmountCents`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DueDate`          date NOT NULL,
    `Rules`            json NULL DEFAULT NULL,
    `Exempt`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `IsNew`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Skip`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Edited`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EditedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`LineID`),
    UNIQUE KEY `UK_ChargeRunLines_One` (`RunID`, `MemberID`, `FeePlanID`),
    KEY `IX_ChargeRunLines_Member` (`MemberID`),
    CONSTRAINT `FK_ChargeRunLines_ChargeRuns`
        FOREIGN KEY (`RunID`) REFERENCES `ChargeRuns` (`RunID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ChargeRunLines_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ChargeRunLines_FeePlans`
        FOREIGN KEY (`FeePlanID`) REFERENCES `FeePlans` (`FeePlanID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
