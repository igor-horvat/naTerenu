USE `naTerenu`;

-- THE CASH DOCUMENTS' NUMBERS, WITH NO GAPS (PLAN §4.14 step 4, §6 `CashCounter`; task 14 makes the
-- table for the CONFIRMATION OF A CASH PAYMENT -- "potvrda o uplati" -- and task 22 adds its
-- uplatnica / isplatnica numbers to the same rule): one row per (club, year, kind) with the last
-- number given. CashNumberNext is the only writer: it raises LastNo INSIDE THE CALLER'S TRANSACTION,
-- so the row's lock makes two parallel cash payments wait for each other and get consecutive
-- numbers; a rolled-back payment rolls its number back too (no gap). A number is never reused: the
-- counter only goes up, and an undone payment keeps its number. The MemberCounters pattern.
CREATE TABLE IF NOT EXISTS `CashCounters` (
    `ClubID`  int(11) UNSIGNED NOT NULL,
    `Year`    smallint(5) UNSIGNED NOT NULL,
    `Kind`    enum('confirmation','uplatnica','isplatnica') COLLATE utf8mb4_unicode_ci NOT NULL,
    `LastNo`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`  timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `Year`, `Kind`),
    CONSTRAINT `FK_CashCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
