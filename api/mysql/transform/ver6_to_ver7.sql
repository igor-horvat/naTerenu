-- naTerenu DB v6 -> v7  FEE PLANS AND CHARGES, WITH HR01 REFERENCES (task 12; PLAN §4.3, §4.4 step 1, §5.5, §6)
--
-- Adds: FeePlans (what a group or a category pays and when, with the income type and the plan's
--       number in the club), FeePlanGroups, MemberFeeRules (a member's discount, exemption or
--       "another plan"), ChargeRuns and ChargeRunLines (a period's draft and what was issued),
--       Charges (what a member owes: one live charge per member, plan and period, with its HR01
--       reference; also the opening balance), and two VIEWS: MemberLedger (the member card's
--       lines; task 14 adds the payments to it) and MemberFeeState (owes / owes long).
-- Uses: Clubs.ChargeRunDay and Clubs.AutoIssueCharges (there since version 1).
-- S3:   nothing.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver6_to_ver7.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE VIEW).

-- A FEE PLAN (PLAN §4.3 step 1, §6 `FeePlan`; task 12): WHAT A GROUP OR A CATEGORY PAYS, AND WHEN.
-- Kept by the treasurer or the president (ClubFeePlanSave); switched off, never deleted (charges
-- point at it).
--   PlanNo      the plan's number IN THE CLUB, 1..9999, the next free one, never reused and never
--               changed: IT IS P3 OF EVERY REFERENCE (HR01 <member>-<YYYYMM>-<plan><K>, FeeReference),
--               so a printed slip stays valid. 0 is the opening balance's.
--   IncomeType  membership (članarina: the same for every member of a category) | training
--               (trenarina, škola sporta: a service) | camp | event_fee (kotizacija) | other. THE
--               TYPE DECIDES THE TAX TREATMENT (RESEARCH §4.3); a charge copies it when issued.
--               NO INVOICE IS ISSUED by this version, whatever the type.
--   Rhythm      monthly   one charge per month of Months ('' = every month of the season)
--               term      one charge in each month of Months (the months a term starts: '9,2')
--               season    ONE charge per member and season: in the first run from Months' month
--                         (or the season's start), and later for who joined since
--               one_off   one charge, due on OneOffDate; its period is that month
--   DueDay      1..28: the day of the period's month a charge is due (not for one_off).
--   Categories  '' or 'active,supporting,...': the membership categories the plan applies to.
--               The groups are FeePlanGroups. A member is in the plan when they are NOW in one of
--               its groups (when it names groups) AND of one of its categories (when it names
--               categories); a plan that names neither reaches a member only through a rule
--               (MemberFeeRules.OtherPlanID).
CREATE TABLE IF NOT EXISTS `FeePlans` (
    `FeePlanID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SeasonID`         int(11) UNSIGNED NOT NULL,
    `PlanNo`           smallint(5) UNSIGNED NOT NULL,
    `Name`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `IncomeType`       enum('membership','training','camp','event_fee','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'membership',
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `Rhythm`           enum('monthly','season','term','one_off') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'monthly',
    `Months`           varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DueDay`           tinyint(3) UNSIGNED NOT NULL DEFAULT '15',
    `OneOffDate`       date NULL DEFAULT NULL,
    `Categories`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Active`           tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Note`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`FeePlanID`),
    UNIQUE KEY `UK_FeePlans_No` (`ClubID`, `PlanNo`),
    KEY `IX_FeePlans_Season` (`SeasonID`, `Active`),
    CONSTRAINT `FK_FeePlans_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_FeePlans_Seasons`
        FOREIGN KEY (`SeasonID`) REFERENCES `Seasons` (`SeasonID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE GROUPS A FEE PLAN APPLIES TO (PLAN §4.3 step 1; task 12): groups of the plan's own season
-- (ClubFeePlanSave checks it). Rewritten whole by every save of the plan.
CREATE TABLE IF NOT EXISTS `FeePlanGroups` (
    `FeePlanID`  int(11) UNSIGNED NOT NULL,
    `GroupID`    int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`FeePlanID`, `GroupID`),
    KEY `IX_FeePlanGroups_Group` (`GroupID`),
    CONSTRAINT `FK_FeePlanGroups_FeePlans`
        FOREIGN KEY (`FeePlanID`) REFERENCES `FeePlans` (`FeePlanID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_FeePlanGroups_ClubGroups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHAT ONE MEMBER PAYS DIFFERENTLY (PLAN §4.3 step 2, §6 `MemberFeeRule`; task 12), set by the
-- treasurer or the president, always with a reason:
--   discount    Percent (whole percents) and / or AmountCents off the plan's amount
--   exempt      nothing is charged
--   other_plan  the member pays OtherPlanID INSTEAD of FeePlanID (FeePlanID NULL: instead of every
--               plan their groups would give them)
--   FeePlanID   the plan the rule is about; NULL = every plan.
--   FromDate / ToDate   the rule holds for the periods (months) from FromDate's month to ToDate's
--               month, both included; NULL = open on that side.
-- A rule is never edited: it is ended (EndedAt) and a new one is made, so the card can say why a
-- past charge was lower. THE AMOUNT RULE IS FeeMemberPlanAmount (its twin: chargeAmount() in
-- feeRules.ts): an exemption wins; else the percents are added (at most 100) and taken off the
-- plan's amount rounded half up to a cent, then the amounts; never below zero.
-- Sibling discounts are set by hand (PLAN §4.1 "Not in v1": no family record).
CREATE TABLE IF NOT EXISTS `MemberFeeRules` (
    `RuleID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `Kind`             enum('discount','exempt','other_plan') COLLATE utf8mb4_unicode_ci NOT NULL,
    `FeePlanID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `Percent`          tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `AmountCents`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Reason`           enum('sibling','social','scholarship','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `ReasonText`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FromDate`         date NULL DEFAULT NULL,
    `ToDate`           date NULL DEFAULT NULL,
    `OtherPlanID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `EndedAt`          datetime NULL DEFAULT NULL,
    `EndedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`RuleID`),
    KEY `IX_MemberFeeRules_Member` (`MemberID`, `EndedAt`),
    KEY `IX_MemberFeeRules_Club` (`ClubID`, `EndedAt`),
    CONSTRAINT `FK_MemberFeeRules_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberFeeRules_FeePlans`
        FOREIGN KEY (`FeePlanID`) REFERENCES `FeePlans` (`FeePlanID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberFeeRules_OtherPlan`
        FOREIGN KEY (`OtherPlanID`) REFERENCES `FeePlans` (`FeePlanID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A CHARGE RUN (obračun; PLAN §4.3 step 3, §6 `ChargeRun`; task 12): the charges of one period
-- (a month, 'YYYYMM') for a club, FIRST A DRAFT, THEN ISSUED.
--   draft    made by the daily job's step on the club's day (DraftedByUserID NULL) or by the
--            treasurer; its lines are ChargeRunLines. NOBODY OWES A DRAFT, and no parent sees it.
--            At most one draft per club and period; refreshing it keeps the lines corrected by hand.
--   issued   its lines became Charges (ChargeRunIssueDo). Final: an issued run is never opened
--            again; a later run for the same period adds only what is missing (a member who
--            joined since).
-- `Auto` = issued by the job (the club's "issue automatically"). Lines / TotalCents are what was
-- issued. Drafting and issuing work in a club in `setup` too; nothing is SENT there (task 13).
CREATE TABLE IF NOT EXISTS `ChargeRuns` (
    `RunID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Period`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`           enum('draft','issued') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `DraftedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DraftedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DraftedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RefreshedAt`      datetime NULL DEFAULT NULL,
    `IssuedAt`         datetime NULL DEFAULT NULL,
    `IssuedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Auto`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Lines`            int(11) UNSIGNED NOT NULL DEFAULT '0',
    `TotalCents`       bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`RunID`),
    KEY `IX_ChargeRuns_Club` (`ClubID`, `Period`, `Status`),
    CONSTRAINT `FK_ChargeRuns_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- A CHARGE (terećenje; PLAN §4.3 steps 4 and 5, §4.4 step 1, §5.12, §6 `Charge`; task 12): WHAT A
-- MEMBER OWES THE CLUB for one plan and one period. ONLY ISSUED CHARGES LIVE HERE (a draft is
-- ChargeRunLines). Amounts are integer euro cents.
--   Kind       fee             a plan's charge (FeePlanID, PlanNo, PlanName and IncomeType as the
--                              plan had them when it was issued)
--              opening         the debt a member brought in when the club started mid-season
--              opening_credit  the same, the other way: the club owes the member. No reference
--                              (nobody pays it); PaidCents = how much of it was used (task 14).
--              At most one live opening or opening credit per member (ClubOpeningSet).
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
-- Written by ChargeRunIssueDo, ClubChargeIssueOne, ClubChargeEdit, ClubChargeStatusSet,
-- ClubOpeningSet and ClubOpeningsApply; each is one transaction and writes who did it.
-- A member who left gets no new charges; no proc deletes a charge.
CREATE TABLE IF NOT EXISTS `Charges` (
    `ChargeID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `Kind`             enum('fee','opening','opening_credit') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'fee',
    `FeePlanID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `PlanNo`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `PlanName`         varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IncomeType`       enum('membership','training','camp','event_fee','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `RunID`            int(11) UNSIGNED NULL DEFAULT NULL,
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
    CONSTRAINT `FK_Charges_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Charges_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Charges_FeePlans`
        FOREIGN KEY (`FeePlanID`) REFERENCES `FeePlans` (`FeePlanID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_Charges_ChargeRuns`
        FOREIGN KEY (`RunID`) REFERENCES `ChargeRuns` (`RunID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE MEMBER CARD'S LINES (kartica člana; PLAN §4.3 step 7; task 12) -- A VIEW, NEVER A STORED
-- BALANCE: every line that moves what a member owes, as a debit (the member owes more) or a credit
-- (the member owes less). The card is this view in date order with a running sum; a member's
-- balance is SUM(DebitCents) - SUM(CreditCents) (above zero = owes).
--   a charge or an opening debt   debit = its amount; cancelled = 0 (the line stays, struck out);
--                                 written off = only what was paid before the write-off
--   an opening credit             credit = its amount (cancelled = 0)
-- TASK 14 EXTENDS THIS VIEW with one more SELECT: each payment (and each undone payment) as a
-- credit line, EntryKind 'payment' -- the card, MemberFeeState and every list then follow by
-- themselves. Keep the column list.
CREATE OR REPLACE VIEW `MemberLedger` AS
    SELECT c.`ClubID`, c.`MemberID`, c.`EntryDate`,
        CAST(IF(c.`Kind` = 'fee', 'charge', c.`Kind`) AS CHAR(16)) AS `EntryKind`,
        c.`ChargeID` AS `RefID`, c.`PlanName`, c.`Period`, c.`DueDate`, CAST(c.`Status` AS CHAR(12)) AS `Status`,
        CAST(CASE WHEN c.`Kind` = 'opening_credit' OR c.`Status` = 'cancelled' THEN 0
                  WHEN c.`Status` = 'written_off' THEN c.`PaidCents`
                  ELSE c.`AmountCents` END AS SIGNED) AS `DebitCents`,
        CAST(IF(c.`Kind` = 'opening_credit' AND c.`Status` <> 'cancelled', c.`AmountCents`, 0) AS SIGNED) AS `CreditCents`
        FROM `Charges` c;

-- "DOES THIS MEMBER OWE, AND FOR HOW LONG" (PLAN §4.3 step 8, §2.1; task 12) -- THE one place:
-- one row per member with a card line.
--   BalanceCents   the ledger's sum (above zero = owes)
--   OverdueCents   the unpaid part of live charges whose due date has passed
--   FeeState       ok    nothing overdue (or the balance is not above zero)
--                  warn  owes: something is overdue
--                  bad   owes long: the oldest overdue charge was due more than 30 days ago
--                        (OWES_LONG_DAYS in feeRules.ts)
-- A member with no row owes nothing ('ok'). WHO GETS WHICH COLUMN is the procs' business: the
-- president and the treasurer the amounts; the secretary only "owes / doesn't" (FeeState <> 'ok');
-- a coach and a team manager the FeeState as one icon, NEVER AN AMOUNT.
CREATE OR REPLACE VIEW `MemberFeeState` AS
    SELECT l.`ClubID`, l.`MemberID`, l.`BalanceCents`, IFNULL(o.`OverdueCents`, 0) AS `OverdueCents`, o.`OldestOverdue`,
        CAST(CASE WHEN l.`BalanceCents` <= 0 OR IFNULL(o.`OverdueCents`, 0) = 0 THEN 'ok'
                  WHEN o.`OldestOverdue` < CURDATE() - INTERVAL 30 DAY THEN 'bad'
                  ELSE 'warn' END AS CHAR(4)) AS `FeeState`
        FROM (SELECT g.`ClubID`, g.`MemberID`, CAST(SUM(g.`DebitCents`) - SUM(g.`CreditCents`) AS SIGNED) AS `BalanceCents`
                  FROM `MemberLedger` g GROUP BY g.`ClubID`, g.`MemberID`) l
        LEFT JOIN (SELECT c.`MemberID`, CAST(SUM(c.`AmountCents` - c.`PaidCents`) AS SIGNED) AS `OverdueCents`, MIN(c.`DueDate`) AS `OldestOverdue`
                       FROM `Charges` c
                       WHERE c.`Kind` IN ('fee', 'opening') AND c.`Status` IN ('open', 'partly') AND c.`DueDate` < CURDATE()
                       GROUP BY c.`MemberID`) o ON o.`MemberID` = l.`MemberID`;

INSERT INTO `VersionDB` (`Version`) SELECT 7 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 7);
