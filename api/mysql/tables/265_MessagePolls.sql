USE `naTerenu`;

-- A 'poll' MESSAGE (task 18; weAndMe's MessagePolls): the question is the message's Body (encrypted), who asked is its
-- FromUserID (the only one who closes it). Open while ClosedAt is NULL and CloseAt (if any) has not passed -- worked out
-- at read time. Both UTC. Not anonymous (who chose what is shown), as in weAndMe. A club's formal polls and decisions are
-- task 24's, not these.
CREATE TABLE IF NOT EXISTS `MessagePolls` (
    `PollID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`  bigint(20) UNSIGNED NOT NULL,
    `IsMultiple` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CloseAt`    datetime NULL DEFAULT NULL,
    `ClosedAt`   datetime NULL DEFAULT NULL,
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`PollID`),
    UNIQUE KEY `UK_MessagePolls_Message` (`MessageID`),
    CONSTRAINT `FK_MessagePolls_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
