USE `naTerenu`;

-- "NE SMIJE RADITI S DJECOM OD <DATE>" (PLAN §4.13 step 3, §6 `ChildWorkBan`; Zakon o sportu čl. 111; task 21): a PENDING
-- CASE (a criminal case for an offence against a minor is open: čl. 111/5) or a CONVICTION, recorded by the PRESIDENT ONLY
-- behind the step-up (ChildWorkBanCreate). IN THE SAME CALL the person leaves every group with minors (their GroupCoaches
-- rows of the current season's groups with minors) and every conversation of the club with minors (ChatRemoveFromMinors),
-- and no proc puts them back while the ban is open (ChildWorkBanGroupsEnforce, ClubRoleGroupsSet / ClubGroupCoachesSet:
-- 117895). NEVER THE OFFENCE: there is no such column (bin/CheckSensitiveProcs.sh).
--   FromDate       "ne smije raditi s djecom od"; RemovedOn the day the API took them out (the same call)
--   ConvictionOn   for a conviction: the day the club learned of it -- the three dated steps count from it:
--     RemovedBy      + 3 days: removed from the work with children (done by the API at once: RemovedOn)
--     ContractBy     + 8 days: the contract ended (ContractStep open | done | na, ContractDoneOn)
--     OfficeBy       + 30 days: the office left (OfficeStep, OfficeDoneOn)
--   A pending case has no steps (NULL); it may become a conviction (the same row: ChildWorkBanCreate with Kind conviction).
--   Lifted*        the ban lifted (audited; LiftReason, never a text): the conversations follow the roles again
--                  (ChatExclusionLift); the groups are assigned again by hand
-- Who sees it: the president; the secretary only with Clubs.SecretarySeesBackground; the person their own. Every look and
-- change is in SensitiveAccessLog. An erase clears the ids and keeps the row with PersonName (the club's record).
CREATE TABLE IF NOT EXISTS `ChildWorkBans` (
    `BanID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `UserID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Kind`             enum('pending','conviction') COLLATE utf8mb4_unicode_ci NOT NULL,
    `FromDate`         date NOT NULL,
    `RemovedOn`        date NULL DEFAULT NULL,
    `RemovedGroups`    smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `ConvictionOn`     date NULL DEFAULT NULL,
    `RemovedBy`        date NULL DEFAULT NULL,
    `ContractBy`       date NULL DEFAULT NULL,
    `ContractStep`     enum('open','done','na') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ContractDoneOn`   date NULL DEFAULT NULL,
    `OfficeBy`         date NULL DEFAULT NULL,
    `OfficeStep`       enum('open','done','na') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `OfficeDoneOn`     date NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`        datetime NULL DEFAULT NULL,
    `LiftedAt`         datetime NULL DEFAULT NULL,
    `LiftedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `LiftedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LiftReason`       enum('case_closed','acquitted','mistake','other') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    PRIMARY KEY (`BanID`),
    KEY `IX_ChildWorkBans_Person` (`ClubID`, `UserID`, `LiftedAt`),
    KEY `IX_ChildWorkBans_User` (`UserID`),
    KEY `IX_ChildWorkBans_Created` (`CreatedByUserID`),
    KEY `IX_ChildWorkBans_Lifted` (`LiftedByUserID`),
    CONSTRAINT `FK_ChildWorkBans_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
