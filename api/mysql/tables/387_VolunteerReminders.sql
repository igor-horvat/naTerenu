USE `naTerenu`;

-- THE YEARLY REPORT'S REMINDER, ONCE PER STEP (PLAN §4.28 step 9; task 83): the daily step `volunteers` (VolunteerRemindersRun) alerts
-- a club's secretaries (else its presidents) from 1 March ('first') and 7 days before the due day ('last', unless the obligation line
-- is done), for the year before -- only a club with volunteering recorded that year. Holds no person: an erase has nothing here.
CREATE TABLE IF NOT EXISTS `VolunteerReminders` (
    `ClubID`   int(11) UNSIGNED NOT NULL,
    `Year`     smallint(5) UNSIGNED NOT NULL,
    `Step`     enum('first','last') COLLATE utf8mb4_unicode_ci NOT NULL,
    `SentAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Alerts`   smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ClubID`, `Year`, `Step`),
    CONSTRAINT `FK_VolunteerReminders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
