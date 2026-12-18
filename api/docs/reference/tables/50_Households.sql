USE `weAndMe`;

-- The family. Everything shared in weAndMe hangs off this row, not off a UserID —
-- birthdays, bills, todos, the calendar. That is decision D in devel-PLAN-weAndMe.md,
-- and it is the reason this table exists before any of those features.
--
-- An owner, members with roles, and invites. The member cap is a plan limit
-- (`Plans.MaxMembers`) rather than a purchased quantity — seats are not what is
-- being sold here.
CREATE TABLE `Households` (
    `HouseholdID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `OwnerUserID`  int(11) UNSIGNED NOT NULL,
    `Name`         varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'My family',
    -- Short human-typable code, as an alternative to the e-mailed invite link.
    -- CHAR(8) uppercase alphanumeric, generated in HouseholdCreate.
    `InviteCode`   char(8) COLLATE utf8mb4_unicode_ci NOT NULL,
    `IsDeleted`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`HouseholdID`),
    UNIQUE KEY `UK_Households_InviteCode` (`InviteCode`),
    KEY `FK_Households_Users_idx` (`OwnerUserID`),
    CONSTRAINT `FK_Households_Users`
        FOREIGN KEY (`OwnerUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
