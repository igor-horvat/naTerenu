USE `weAndMe`;

-- Module `messages` (DB 50). Who a chat reminder alerts -- written when it is made,
-- one row per person, the same people the ReminderQueue rows were queued for.
--
-- Holds a UserID: AdminUserErase deletes the person's rows and UserDataExportGet lists
-- the reminders they were to get ('messageRemindersForYou').
CREATE TABLE `MessageReminderRecipients` (
    `ReminderID` int(11) UNSIGNED NOT NULL,
    `UserID`     int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`ReminderID`, `UserID`),
    KEY `IDX_MessageReminderRecipients_User` (`UserID`),
    CONSTRAINT `FK_MessageReminderRecipients_Reminders`
        FOREIGN KEY (`ReminderID`) REFERENCES `MessageReminders` (`ReminderID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageReminderRecipients_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
