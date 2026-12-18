USE `naTerenu`;

-- A CRIMINAL-RECORD CERTIFICATE (posebno uvjerenje, ZPPOKER čl. 14(2); PLAN §4.13 step 2, §4.0, §6 `BackgroundCheck`, §9
-- question 17 -- the plan's recommendation, the lawyer confirms; task 21). ONE ROW PER CHECK, AND ONLY DATES AND "CLEAR: YES":
-- the table has NO column for the document, its content, an offence or a note, on purpose (GDPR čl. 10; RESEARCH §4.7;
-- bin/CheckSensitiveProcs.sh fails on one). A certificate that is NOT clear is not recorded here: the president records a
-- ChildWorkBan instead.
--   ConsentOn       the day the person consented to the request (the request is made only with it)
--   RequestedOn     the day the club asked for the certificate (not before ConsentOn)
--   IssuedOn        the certificate's day (not before RequestedOn); with it Clear = 1 ("clear: yes")
--   NextCheckOn     the next check: IssuedOn + the club's interval (Clubs.BackgroundMonths, default 12 months: the law sets
--                   none), possibly earlier; IntervalMonths the interval it was worked out with
--   Entered* / Changed*   who of the club (the president, the secretary by the club's switch) entered / last changed it
-- EVERY PROC THAT RETURNS OR CHANGES A ROW of this table for someone other than the caller writes SensitiveAccessLog in
-- the same call (PLAN §5.8). Who sees it: the president; the secretary only with Clubs.SecretarySeesBackground; the person
-- their own (BackgroundMine). Our admin never. An erase clears the ids and keeps the row with PersonName (the club's record).
CREATE TABLE IF NOT EXISTS `BackgroundChecks` (
    `BackgroundCheckID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `UserID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConsentOn`          date NULL DEFAULT NULL,
    `RequestedOn`        date NULL DEFAULT NULL,
    `IssuedOn`           date NULL DEFAULT NULL,
    `Clear`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `NextCheckOn`        date NULL DEFAULT NULL,
    `IntervalMonths`     tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `EnteredRole`        enum('president','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`          datetime NULL DEFAULT NULL,
    `ChangedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ChangedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`BackgroundCheckID`),
    KEY `IX_BackgroundChecks_Person` (`ClubID`, `UserID`, `IssuedOn`),
    KEY `IX_BackgroundChecks_User` (`UserID`),
    KEY `IX_BackgroundChecks_Entered` (`EnteredByUserID`),
    KEY `IX_BackgroundChecks_Changed` (`ChangedByUserID`),
    CONSTRAINT `FK_BackgroundChecks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
