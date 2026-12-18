USE `weAndMe`;

-- Module `messages` (DB 50). A 'poll' message: the question is the message's Body,
-- who asked is its FromUserID (the only one who may close it).
--
-- Open while ClosedAt is NULL and CloseAt (if any) has not passed -- worked out at
-- read time, so nothing has to run at CloseAt. Both UTC, like ReminderQueue.FireAt:
-- the phone sends an instant, every reader shows it in their own time.
--
-- Not anonymous on purpose: in a family "who wants pizza" is the point
-- (docs/messages-viber-whatsapp.md).
CREATE TABLE `MessagePolls` (
    `PollID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`  bigint(20) UNSIGNED NOT NULL,
    -- 0 = one answer per person, 1 = as many as they like.
    `IsMultiple` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CloseAt`    datetime NULL DEFAULT NULL,
    `ClosedAt`   datetime NULL DEFAULT NULL,
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PollID`),
    UNIQUE KEY `UK_MessagePolls_Message` (`MessageID`),
    CONSTRAINT `FK_MessagePolls_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
