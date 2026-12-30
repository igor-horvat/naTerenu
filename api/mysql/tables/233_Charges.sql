USE `naTerenu`;

-- A CHARGE (terećenje; PLAN §4.3 steps 4 and 5, §4.4 step 1, §5.12, §6 `Charge`; task 12): WHAT A
-- MEMBER OWES THE CLUB for one plan and one period. ONLY ISSUED CHARGES LIVE HERE (a draft is
-- ChargeRunLines). Amounts are integer euro cents.
--   Kind       fee             a plan's charge (FeePlanID, PlanNo, PlanName and IncomeType as the
--                              plan had them when it was issued)
--              opening         the debt a member brought in when the club started mid-season
--              opening_credit  the same, the other way: the club owes the member. No reference
--                              (nobody pays it); PaidCents = how much of it was used (task 14).
--              At most one live opening or opening credit per member (ClubOpeningSet).
--              refund          a credit PAID BACK (task 77, CreditRefunds): a debit with no reference, paid at once by the
--                              member's credit (MemberCreditSpend) -- so the credit pays nothing else meanwhile
--              transfer_out    a credit MOVED to a brother or sister (task 77, CreditTransfers): the giver's debit, paid
--                              by the giver's credit at once
--              transfer_in     the receiver's side: a source of credit as an opening credit (PaidCents = how much of it
--                              was used). The three have PlanNo 10001+ (CreditPlanNoNext) and never a slip or a reminder.
--   Period     'YYYYMM'; for a one-off and an opening, the month it is due.
--   Reference  model HR01, <MemberNo>-<Period>-<PlanNo><K> (FeeReference; K = MOD11INI over all
--              the digits; PlanNo 0 = the opening). ONE LIVE CHARGE PER (member, plan, period), so
--              the reference finds the charge: UK_Charges_Live -- `Live` is NULL for a cancelled
--              charge, so cancelling and issuing again is possible and nothing else is.
--   Status     open | partly | paid (task 14 moves them with PaidCents) | cancelled | written_off.
--              Cancelling and writing off need a Reason, say who and when, and are audited
--              (ClubChargeStatusSet). AN ISSUED CHARGE WITH A PAYMENT IS NEVER EDITED
--              (ClubChargeEdit refuses when PaidCents > 0): cancel it and issue again.
--   EntryDate  the day it was issued (an opening: the day the balance is of): the card's order.
--   A COURT CHARGE (task 71, PLAN §4.18): Kind 'fee', IncomeType 'court', FeePlanID NULL, PlanNo 9000-9999 -- 9000 the
--              month's charge of a member (the charge run), 9001-9999 one booking's or a no-show's (CourtPlanNoNext); fee plans
--              stop at 8999 (ClubFeePlanSave). Its bookings point at it (Bookings.ChargeID / FeeChargeID). It is paid, reminded
--              and matched as every fee is.
--   INSTALMENTS (task 77, PLAN §4.22 step 3): a charge SPLIT into N parts (ClubChargeInstalmentsSet). Each part is a
--              charge of its own -- Kind 'fee', the parent's plan, income type and period, PlanNo 9001-9999 (CourtPlanNoNext),
--              PlanName "Rata k/N: <name>", its own due date, reference and slips -- with InstalmentOfChargeID = the parent
--              and InstalmentNo k (1..N), Instalments N. THE PARENT is cancelled ("Podijeljeno na N rata"), InstalmentNo 0,
--              Instalments N: what was paid of it is released to the credit and the credit rule puts it on the parts.
--              Reminders and debts follow the parts by themselves (they read live charges). A split charge is not
--              charged again by the run (FeeRunCandidates) nor issued again (ClubChargeIssueOne).
-- Written by ChargeRunIssueDo, ClubChargeIssueOne, ClubChargeEdit, ClubChargeStatusSet,
-- ClubOpeningSet and ClubOpeningsApply; each is one transaction and writes who did it.
-- A member who left gets no new charges; no proc deletes a charge.
CREATE TABLE IF NOT EXISTS `Charges` (
    `ChargeID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `Kind`             enum('fee','opening','opening_credit','refund','transfer_out','transfer_in') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'fee',
    `FeePlanID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `PlanNo`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `PlanName`         varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IncomeType`       enum('membership','training','camp','event_fee','other','court') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `RunID`            int(11) UNSIGNED NULL DEFAULT NULL,
    `InstalmentOfChargeID` int(11) UNSIGNED NULL DEFAULT NULL,
    `InstalmentNo`     tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Instalments`      tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Period`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `BaseCents`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DiscountCents`    int(11) UNSIGNED NOT NULL DEFAULT '0',
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `PaidCents`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DueDate`          date NOT NULL,
    `EntryDate`        date NOT NULL,
    `Model`            char(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HR01',
    `Reference`        varchar(22) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','partly','paid','cancelled','written_off') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `Reason`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StatusByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `StatusByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StatusAt`         datetime NULL DEFAULT NULL,
    `IssuedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IssuedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Live`             tinyint(1) GENERATED ALWAYS AS (IF(`Status` = 'cancelled', NULL, 1)) STORED,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ChargeID`),
    UNIQUE KEY `UK_Charges_Live` (`MemberID`, `PlanNo`, `Period`, `Live`),
    KEY `IX_Charges_Club` (`ClubID`, `Period`, `Status`),
    KEY `IX_Charges_Reference` (`ClubID`, `Reference`),
    KEY `IX_Charges_Due` (`MemberID`, `Status`, `DueDate`),
    KEY `IX_Charges_Run` (`RunID`),
    -- the plan's foreign key's own index, named here so that a fresh build lists the keys as a database migrated to 27 does (task 77)
    KEY `FK_Charges_FeePlans` (`FeePlanID`),
    KEY `IX_Charges_InstalmentOf` (`InstalmentOfChargeID`),
    CONSTRAINT `FK_Charges_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Charges_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Charges_FeePlans`
        FOREIGN KEY (`FeePlanID`) REFERENCES `FeePlans` (`FeePlanID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_Charges_ChargeRuns`
        FOREIGN KEY (`RunID`) REFERENCES `ChargeRuns` (`RunID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
