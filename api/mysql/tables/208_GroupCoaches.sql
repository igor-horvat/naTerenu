USE `naTerenu`;

-- THE GROUPS A ROLE COVERS (PLAN §2.1 "a coach's and a team manager's role names the groups it
-- covers"; §6 `ClubRole.groups[]` and `GroupCoach` are this one table). One row per (coach or
-- team-manager role, group); Kind says main or assistant (a team manager's rows are 'main').
-- The board's roles (president, treasurer, secretary) cover the whole club and have no rows.
-- Written only by ClubRoleAdd / ClubRoleGroupsSet, which check the group is of the role's club.
CREATE TABLE IF NOT EXISTS `GroupCoaches` (
    `ClubRoleID`  int(11) UNSIGNED NOT NULL,
    `GroupID`     int(11) UNSIGNED NOT NULL,
    `Kind`        enum('main','assistant') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'main',
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubRoleID`, `GroupID`),
    KEY `IX_GroupCoaches_Group` (`GroupID`),
    CONSTRAINT `FK_GroupCoaches_ClubRoles`
        FOREIGN KEY (`ClubRoleID`) REFERENCES `ClubRoles` (`ClubRoleID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_GroupCoaches_ClubGroups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
