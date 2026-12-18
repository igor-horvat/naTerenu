USE `naTerenu`;

-- WHAT THE DAILY STEP `medical` SENT (PLAN §4.11 step 5, §5.11; task 20), ONCE PER STEP: one row per reminder and
-- receiver, so a second run the same day (or the next day) adds nothing (UK_MedicalReminders_Once).
--   Kind     d30 | d7 | d0  -- to the member's adults (full guardians, and the member's own account) 30 and 7 days
--                              before the day a certificate is needed (FitUntil, or for a new member the joining day +
--                              1 month) and on that day (up to 3 days late, should the job miss a day)
--            digest         -- the weekly counts to the secretary (the presidents when the club has none) and to each
--                              coach for their groups ("uskoro istječe 3, istekla 1, nema je 2"); ONE PER ISO WEEK
--   ForDate  the day it is about (d*: the due day; digest: the week's Monday)
--   MemberID the member (0 for a digest: no foreign key)
-- Only ACTIVE clubs (ClubSendCheck 'parents': nothing in setup). A warning only: nothing is ever blocked. An erase
-- deletes the account's rows.
CREATE TABLE IF NOT EXISTS `MedicalReminders` (
    `ReminderID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `MemberID`    int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UserID`      int(11) UNSIGNED NOT NULL,
    `Kind`        enum('d30','d7','d0','digest') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ForDate`     date NOT NULL,
    `SentAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReminderID`),
    UNIQUE KEY `UK_MedicalReminders_Once` (`Kind`, `ClubID`, `MemberID`, `UserID`, `ForDate`),
    KEY `IX_MedicalReminders_User` (`UserID`),
    KEY `IX_MedicalReminders_Member` (`MemberID`),
    CONSTRAINT `FK_MedicalReminders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
