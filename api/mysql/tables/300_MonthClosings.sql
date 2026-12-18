USE `naTerenu`;

-- A CLOSED MONTH OF ONE ACCOUNT (zaključen mjesec; PLAN §4.14 step 5, §6 `MonthClosing`; task 22): the treasurer (or the
-- president) closes a month that has ENDED; from then on THAT MONTH'S ENTRIES OF THAT ACCOUNT CHANGE ONLY BY STORNO -- no new
-- hand entry dated in it, no correction, no attachment removed, the opening balance fixed; whatever still arrives for it (a
-- late statement line, an undone payment, a storno) is dated the first open day (TreasuryOpenDayGet). Closing a month closes
-- every earlier open month of the account too (one row each, in order). Refused while a SUGGESTED (untyped) expense of those
-- months waits (117934). Never reopened in this version.
--   Month         'YYYYMM'
--   BalanceCents  the account's balance at the month's end, as it was when closed
CREATE TABLE IF NOT EXISTS `MonthClosings` (
    `AccountID`       int(11) UNSIGNED NOT NULL,
    `Month`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `BalanceCents`    bigint(20) NOT NULL DEFAULT '0',
    `ClosedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ClosedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClosedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`AccountID`, `Month`),
    KEY `IX_MonthClosings_Club` (`ClubID`, `Month`),
    KEY `IX_MonthClosings_Closed` (`ClosedByUserID`),
    CONSTRAINT `FK_MonthClosings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MonthClosings_Accounts`
        FOREIGN KEY (`AccountID`) REFERENCES `TreasuryAccounts` (`AccountID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
