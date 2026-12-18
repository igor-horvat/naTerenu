USE `naTerenu`;

-- A MEMBER IN A GROUP, WITH THE HISTORY OF MOVES (PLAN §4.1 step 7, §6 `MemberGroup`). One row per
-- stay: FromDate, and ToDate when it ended. A ROW WITH ToDate NULL IS "IN THAT GROUP NOW" -- the
-- roster, a coach's view and every later task (fees, the calendar, the chats) read exactly that.
-- A move closes the old row and opens a new one; nothing is ever deleted. Leaving the club closes
-- every open row. Written only by ClubMemberSave (a new member), ClubMemberGroupsSet,
-- ClubMemberLeftSet and ClubSeasonNew.
CREATE TABLE IF NOT EXISTS `MemberGroups` (
    `MemberGroupID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `GroupID`         int(11) UNSIGNED NOT NULL,
    `FromDate`        date NOT NULL,
    `ToDate`          date NULL DEFAULT NULL,
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MemberGroupID`),
    KEY `IX_MemberGroups_Member` (`MemberID`, `ToDate`),
    KEY `IX_MemberGroups_Group` (`GroupID`, `ToDate`),
    CONSTRAINT `FK_MemberGroups_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberGroups_ClubGroups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
