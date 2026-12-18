USE `naTerenu`;

-- A CHARGE RUN (obračun; PLAN §4.3 step 3, §6 `ChargeRun`; task 12): the charges of one period
-- (a month, 'YYYYMM') for a club, FIRST A DRAFT, THEN ISSUED.
--   draft    made by the daily job's step on the club's day (DraftedByUserID NULL) or by the
--            treasurer; its lines are ChargeRunLines. NOBODY OWES A DRAFT, and no parent sees it.
--            At most one draft per club and period; refreshing it keeps the lines corrected by hand.
--   issued   its lines became Charges (ChargeRunIssueDo). Final: an issued run is never opened
--            again; a later run for the same period adds only what is missing (a member who
--            joined since).
-- `Auto` = issued by the job (the club's "issue automatically"). Lines / TotalCents are what was
-- issued. Drafting and issuing work in a club in `setup` too; nothing is SENT there (task 13).
CREATE TABLE IF NOT EXISTS `ChargeRuns` (
    `RunID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Period`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`           enum('draft','issued') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `DraftedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DraftedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DraftedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RefreshedAt`      datetime NULL DEFAULT NULL,
    `IssuedAt`         datetime NULL DEFAULT NULL,
    `IssuedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Auto`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Lines`            int(11) UNSIGNED NOT NULL DEFAULT '0',
    `TotalCents`       bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`RunID`),
    KEY `IX_ChargeRuns_Club` (`ClubID`, `Period`, `Status`),
    CONSTRAINT `FK_ChargeRuns_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
