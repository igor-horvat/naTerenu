USE `naTerenu`;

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
