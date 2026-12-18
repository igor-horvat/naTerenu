USE `naTerenu`;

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
