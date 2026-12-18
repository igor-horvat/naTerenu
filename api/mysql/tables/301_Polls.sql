USE `naTerenu`;

-- A POLL TO AN AUDIENCE (anketa; PLAN §4.15 "Polls", §6 `Poll`, §9 question 27; task 24). ALWAYS ADVISORY: without a clause in
-- the statute an app vote is a consultation (Zakon o udrugama čl. 13(3); RESEARCH §5.2), so the poll, its alert, its results
-- and its Excel all say "Anketa: savjetodavno, nije odluka kluba". The first version has no binding vote (Phase 3).
-- Who asks (PollWriteCheck = the announcements' rule, ClubAnnouncementWriteCheck): the president and the secretary anyone in
-- the club; a coach / team manager their OWN groups (never the board). Only an ACTIVE club asks (nothing in setup: 117009).
-- Who it reaches (PollAudienceFill): the announcements' audience rule WITHOUT helpers (pratnja do not get polls: PLAN §2.1) and
-- without the club's typed contacts (an answer needs an account); never the author. FIXED WHEN ASKED (PollRecipients).
--   Question / Multiple (1 = several answers) / Anonymous (1 = no link from an account to its choice is stored)
--   ResultsWhen  answered (a recipient sees the counts once they have answered) | closed (only after it closes); the author
--                and the president / secretary see the counts all along -- and, for a NAMED poll only, who chose what
--   ClosesAt     a UTC instant (the asker picks it: up to 90 days); ClosedAt = closed earlier by hand (PollClose)
-- An erase clears the user ids; AuthorName stays (the club's record of what was asked).
CREATE TABLE IF NOT EXISTS `Polls` (
    `PollID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `AuthorUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `AuthorName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AuthorRole`      enum('president','secretary','coach','team_manager') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Question`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Scope`           enum('club','sections','groups') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ToParents`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToPlayers`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToCoaches`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToBoard`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Multiple`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Anonymous`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ResultsWhen`     enum('answered','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'answered',
    `ClosesAt`        datetime NOT NULL,
    `RecipientCount`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`       datetime NOT NULL,
    `ClosedAt`        datetime NULL DEFAULT NULL,
    `ClosedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ClosedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`PollID`),
    KEY `IX_Polls_Club` (`ClubID`, `CreatedAt`),
    KEY `IX_Polls_Author` (`AuthorUserID`),
    KEY `IX_Polls_ClosedBy` (`ClosedByUserID`),
    CONSTRAINT `FK_Polls_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
