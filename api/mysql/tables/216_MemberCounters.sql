USE `naTerenu`;

-- THE MEMBER-NUMBER COUNTER (PLAN §4.1 step 2, §6 `MemberCounter`): one row per club with the last
-- number given. MemberNumberNext is the only writer: it raises LastNo inside the caller's
-- transaction, so the row's lock makes two parallel inserts wait for each other and get two
-- different numbers. A number is never reused: the counter only goes up.
CREATE TABLE IF NOT EXISTS `MemberCounters` (
    `ClubID`  int(11) UNSIGNED NOT NULL,
    `LastNo`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`  timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_MemberCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
