USE `naTerenu`;

-- A ROLE PER (USER, CLUB) (PLAN §2.1, §5.3, §6; decided 11.11.2026). One account works
-- everywhere: a parent in two clubs, a coach in one of them, the treasurer of a third.
-- NEVER IN THE JWT: every procedure takes the caller's UserID and asks ClubAccessGet; no route
-- trusts a club id from the request without that check.
--
--   president     the zastupnik: everything in the club. Set by our admin at onboarding, then
--                 by another president.
--   treasurer     set by the president
--   secretary     set by the president
--   coach         set by the president or the secretary, PER GROUP (GroupCoaches)
--   team_manager  as coach
-- A user may hold several rows in one club (a coach who is also the treasurer); one row per
-- (club, user, role). A role that ended (Active 0, ToDate) is the same row, re-opened when
-- given again. Being a parent or a player is NOT a club role: it follows from a guardian link
-- and a member record (MemberAccessCheck, task 08).
CREATE TABLE IF NOT EXISTS `ClubRoles` (
    `ClubRoleID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`         int(11) UNSIGNED NOT NULL,
    `UserID`         int(11) UNSIGNED NOT NULL,
    `Role`           enum('president','treasurer','secretary','coach','team_manager') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Active`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `FromDate`       date NOT NULL,
    `ToDate`         date NULL DEFAULT NULL,
    `GivenByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubRoleID`),
    UNIQUE KEY `UK_ClubRoles_One` (`ClubID`, `UserID`, `Role`),
    KEY `IX_ClubRoles_User` (`UserID`, `Active`),
    CONSTRAINT `FK_ClubRoles_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubRoles_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
