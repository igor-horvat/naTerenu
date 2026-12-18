USE `weAndMe`;

-- Membership, one row per (household, user).
--
-- `Colour` is here from the very first migration even though nothing renders it until
-- the calendar lands (Phase E): a per-member colour is what makes a shared family
-- calendar readable, and adding it later would be an ALTER on a table every feature
-- reads. `DisplayName` lets a household call someone "Mum" without touching Users.
--
-- Role: 0 = owner, 1 = adult, 2 = child.
--   owner  — invites, removes, renames, cannot leave without transferring first
--   adult  — reads and writes every feature
--   child  — denied invites and the whole Bills module (Phase C)
CREATE TABLE `HouseholdMembers` (
    `HouseholdID`  int(11) UNSIGNED NOT NULL,
    `UserID`       int(11) UNSIGNED NOT NULL,
    `Role`         tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `DisplayName`  varchar(60) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Colour`       char(7) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '#4F86F7',
    `JoinedAt`     datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`HouseholdID`, `UserID`),
    KEY `IDX_HouseholdMembers_User` (`UserID`),
    CONSTRAINT `FK_HouseholdMembers_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_HouseholdMembers_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
