USE `naTerenu`;

-- A CLUB REQUEST (PLAN §3.1 steps 1-3, §5.3, §6): a board member with an account asks for their
-- club to get into Na Terenu. The request makes the club's row in status 'requested' (nobody
-- has a role there; ClubID points at it) and keeps WHAT WAS TYPED here, so our admin sees it
-- beside the register's data and it survives a refusal.
--   open      waiting for our admin
--   approved  AdminClubRequestApprove: needs a signed DPA with its PDF on the club's contract
--             record; the club becomes 'setup', the asker gets RoleClaimed, the president is
--             invited when it is somebody else (PresidentEmail)
--   refused   AdminClubRequestRefuse, with a reason the asker reads; the 'requested' club row
--             is deleted (ClubID becomes NULL), so the same OIB may ask again
--   withdrawn the asker's account was erased while the request was open (AdminUserErase)
-- The asker uploads nothing. InRegistry = the OIB was in RnoRegistry when the request was made.
CREATE TABLE IF NOT EXISTS `ClubRequests` (
    `RequestID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,      -- who asked (NULL: the account was erased)
    `Oib`             char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    `LegalName`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ShortName`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`         varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`      varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RnoNumber`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The tax profile, as asked (PLAN §3.1 step 2).
    `LegalForm`       enum('udruga','sdd','doo','obrt','ustanova') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'udruga',
    `InVat`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProfitTaxPayer`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Bookkeeping`     enum('single','double') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'single',
    `FoundedYear`     smallint(5) UNSIGNED NULL DEFAULT NULL,
    -- The role the asker says they hold: a board role only.
    `RoleClaimed`     enum('president','treasurer','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The president, when the asker is not: invited by e-mail at the approval.
    `PresidentEmail`  varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PresidentName`   varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`            varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `InRegistry`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Status`          enum('open','approved','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `RefuseReason`    varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,      -- our admin
    `DecidedAt`       datetime NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`RequestID`),
    KEY `IX_ClubRequests_Status` (`Status`, `CreatedAt`),
    KEY `IX_ClubRequests_User` (`UserID`),
    KEY `IX_ClubRequests_Oib` (`Oib`),
    KEY `IX_ClubRequests_Club` (`ClubID`),
    CONSTRAINT `FK_ClubRequests_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
