USE `naTerenu`;

-- A CLUB (PLAN §1.7, §3.1, §5.3, §6): the legal person -- an udruga in nearly every case.
-- The club is the controller of its data; we are its processor (ClubContracts holds the DPA).
--
-- THE TAX PROFILE (LegalForm, InVat, ProfitTaxPayer, Bookkeeping) decides what the app may
-- generate (PLAN §3.1 step 2): the plain case is an udruga outside VAT with no profit tax.
--
-- STATUS (PLAN §1.4, §3.1; ClubWriteCheck and ClubSendCheck are the two places the rule lives):
--   requested  asked for, not approved (ClubRequestCreate makes these; nobody has a role yet;
--              our admin approves -> setup, or refuses -> the row is deleted)
--   setup      works fully for its board; SENDS NOTHING TO PARENTS
--   active     everything
--   paused     read-only (our admin: e.g. the DPA withdrawn)
--   closed     the club left: no writes, ever; final
-- Our admin switches it (AdminClubStatusSet, audited); the president takes the club from setup
-- to active (ClubGoActive, audited). Both ask the onboarding checklist first (ClubChecklistState).
--
-- THE SETTINGS are the plan's §6 list with its defaults; the tasks that use one read it (the reminder
-- steps are their own table since task 15: DunningSteps).
CREATE TABLE IF NOT EXISTS `Clubs` (
    `ClubID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    -- 11 digits, checksum checked (OibCheck / common/validation/oib.ts). The club's own OIB is
    -- public register data, so it is stored in the clear; MEMBERS' OIBs are encrypted (task 08).
    `Oib`                char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- Exactly as the bank has it: Verification of Payee checks the account holder's name.
    `LegalName`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ShortName`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- /k/<slug>: lower case letters, digits and '-'. Unique.
    `Slug`               varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`            varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`         varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`               varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- ISO 3166-1 alpha-2. Croatia only for now (PLAN §9 question 3); the column is here so
    -- another country later is not a schema change.
    `Country`            char(2) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HR',
    `LegalForm`          enum('udruga','sdd','doo','obrt','ustanova') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'udruga',
    `InVat`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProfitTaxPayer`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Bookkeeping`        enum('single','double') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'single',
    `RnoNumber`          varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RegistryNumber`     varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',   -- Registar udruga
    `ActivityCode`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',   -- for the books' header
    `FoundedYear`        smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Status`             enum('requested','setup','active','paused','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'setup',
    `StatusAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- What the club is on paper (ClubPlans). What it may USE is ClubEffectivePlanGet's answer.
    `PlanID`             tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    -- A private S3 key under clubs/<ClubID>/ (S3ReferencedKeysGet lists it).
    `LogoS3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ContactEmail`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContactPhone`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Website`            varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The person in the club who gets reports of a concern (PLAN §3.1 step 5). No foreign key:
    -- it must hold a club role here, which ClubSafeguardingSet checks.
    `SafeguardingUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    -- ---- settings (PLAN §6), with the plan's defaults ----
    -- The reminder steps (PLAN §4.6) are the table DunningSteps (task 15; no row = the defaults).
    `ChargeRunDay`              tinyint(3) UNSIGNED NOT NULL DEFAULT '1',    -- 1..28
    `AutoIssueCharges`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PhotosInMinorsChats`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ParentChats`               tinyint(1) UNSIGNED NOT NULL DEFAULT '0',    -- parent <-> parent
    `SecretarySeesBackground`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    -- Task 21: the club's interval for a new criminal-record check, in months (PLAN §4.13 step 2: the law sets none; default 12)
    `BackgroundMonths`          tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `MembersSeeList`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ManagersTakeAttendance`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    -- Task 16: a team manager writes events (and answers for a player who phoned) for own groups, as a
    -- coach does (PLAN §2.1 "as coach"); the club may switch it off (EventWriteCheck).
    `ManagersEditEvents`        tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PublicPage`                tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    -- Task 79: THE AGE LIMIT for a team match's goals per child and for rankings (PLAN §4.24 step 5, §9 question 31): a player
    -- under it on the match's day is never named as a scorer to other families or in public, and is in no ranking. Our default 12;
    -- a club may only make it stricter (12-18; ClubTeamMatchSettingsSet).
    `MatchStatsMinAge`          tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    -- The board opened "what parents will get" (the checklist's preview line; task 10).
    `PreviewSeenAt`             datetime NULL DEFAULT NULL,
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    UNIQUE KEY `UK_Clubs_Oib` (`Oib`),
    UNIQUE KEY `UK_Clubs_Slug` (`Slug`),
    KEY `IX_Clubs_Status` (`Status`),
    CONSTRAINT `FK_Clubs_ClubPlans`
        FOREIGN KEY (`PlanID`) REFERENCES `ClubPlans` (`PlanID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
