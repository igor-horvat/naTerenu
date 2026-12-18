USE `naTerenu`;

-- WHICH GROUPS AN EVENT IS FOR (PLAN §4.7 step 1, §6 `EventGroup`; task 16): one or more of the club's
-- groups of the current season. The occurrence's list (who is asked "Dolazim / Ne dolazim") is the
-- members whose stay in one of these groups covers its day (MemberGroups FromDate <= day < ToDate or
-- open, not left by then): a member who moves or leaves drops out of the FUTURE lists, the past ones keep
-- them (EventOccMembersFill). A coach writes only events whose every group is theirs (EventWriteCheck).
CREATE TABLE IF NOT EXISTS `EventGroups` (
    `EventID`  int(11) UNSIGNED NOT NULL,
    `GroupID`  int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`EventID`, `GroupID`),
    KEY `IX_EventGroups_Group` (`GroupID`),
    CONSTRAINT `FK_EventGroups_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventGroups_ClubGroups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
