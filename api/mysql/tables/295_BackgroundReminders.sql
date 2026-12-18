USE `naTerenu`;

-- WHAT THE DAILY STEP `background` SENT (PLAN §4.13 step 5, §4.12 step 2; task 21), ONCE EACH (UK_BackgroundReminders_Once):
--   digest       to the PRESIDENTS, once per ISO week (ForDate = its Monday): the counts of missing checks, checks due
--                again within 30 days or overdue, requested and not issued, and open steps -- COUNTS ONLY, never a name
--   step_before  to the presidents, 2 days before a ban's step is due (RefID = the ban, ForDate = the step's day)
--   step_due     on the step's day (up to 3 days late)
--   coaches      to the SECRETARIES (the presidents when there is none), once per ISO week: the count of the coach
--                register's warnings
-- Only ACTIVE clubs. An erase deletes the receiver's rows.
CREATE TABLE IF NOT EXISTS `BackgroundReminders` (
    `ReminderID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `UserID`      int(11) UNSIGNED NOT NULL,
    `Kind`        enum('digest','step_before','step_due','coaches') COLLATE utf8mb4_unicode_ci NOT NULL,
    `RefID`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ForDate`     date NOT NULL,
    `SentAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReminderID`),
    UNIQUE KEY `UK_BackgroundReminders_Once` (`Kind`, `ClubID`, `RefID`, `UserID`, `ForDate`),
    KEY `IX_BackgroundReminders_User` (`UserID`),
    CONSTRAINT `FK_BackgroundReminders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
