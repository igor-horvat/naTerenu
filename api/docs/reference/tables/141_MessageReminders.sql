USE `weAndMe`;

-- Module `messages` (DB 50). A 'reminder' message ("Dentist tomorrow 9:00"): the text
-- is the message's Body, who made it its FromUserID (the only one who may cancel it).
--
-- Delivered by the ONE reminder path there is: a ReminderQueue row per recipient
-- (Kind 'message', RefID = ReminderID, FireAt = RemindAt), drained every five minutes
-- into an alert ('message_reminder', RefID = the conversation, so the alert opens it).
-- RemindAt is UTC like FireAt. Status 0 pending, 1 sent (stamped by
-- MessageReminderFired as the first recipient is told), 2 cancelled.
--
-- ReminderQueueClaim cancels a queue row at fire time when the reminder is gone or
-- cancelled, or its recipient is no longer in the chat or the family.
CREATE TABLE `MessageReminders` (
    `ReminderID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`   bigint(20) UNSIGNED NOT NULL,
    `RemindAt`    datetime NOT NULL,
    -- 1 = everybody in the chat when it was made; 0 = the chosen people.
    `ForAll`      tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Status`      tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `SentAt`      datetime NULL DEFAULT NULL,
    `CancelledAt` datetime NULL DEFAULT NULL,
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReminderID`),
    UNIQUE KEY `UK_MessageReminders_Message` (`MessageID`),
    CONSTRAINT `FK_MessageReminders_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
