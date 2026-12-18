USE `naTerenu`;

-- A PAUSE OF A MEMBER'S REMINDERS (pauza podsjetnika; PLAN §4.6 step 3, §6 `DunningPause`; task 15):
-- a social case, an agreement with the board. While it holds -- FromDate <= the day <= Until, not
-- ended -- the daily step sends this member's payers nothing (DunningCandidatesFill: 'paused'), and
-- a reminder still waiting for its mail is dropped (DunningMessageClaim).
--   Until    the end date is REQUIRED (at most a year ahead); the pause ends by itself after it.
--   Reason   SEEN ONLY BY THE TREASURER AND THE PRESIDENT (ClubDebtorsList's `full` shape, the
--            card): never the secretary, a coach, a parent or an export.
--   EndedAt  ended early by hand (ClubDunningPauseEnd), or replaced by a newer pause: at most one
--            open pause per member (ClubDunningPauseSet ends the old one).
-- Written by ClubDunningPauseSet / ClubDunningPauseEnd (audited dunning.pause / dunning.pause-end).
-- The club's record: never deleted; an erased account's ids are cleared, the names stay.
CREATE TABLE IF NOT EXISTS `DunningPauses` (
    `PauseID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`         int(11) UNSIGNED NOT NULL,
    `MemberID`       int(11) UNSIGNED NOT NULL,
    `FromDate`       date NOT NULL,
    `Until`          date NOT NULL,
    `Reason`         varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `EndedAt`        datetime NULL DEFAULT NULL,
    `EndedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `EndedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`PauseID`),
    KEY `IX_DunningPauses_Member` (`MemberID`, `EndedAt`, `Until`),
    KEY `IX_DunningPauses_Club` (`ClubID`, `EndedAt`),
    CONSTRAINT `FK_DunningPauses_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_DunningPauses_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
