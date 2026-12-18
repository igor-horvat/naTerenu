USE `naTerenu`;

-- THE PICTURES OF A 'photos' MESSAGE (task 18; weAndMe's MessagePhotos): 1 to 10 per send, PRIVATE files under
-- chat/<ClubID>/<uuid>.<ext>, streamed by GET /chat/photos/:id only to a member of that conversation whose history reaches
-- the message (MessagePhotoGet). PHOTOS IN A CONVERSATION WITH MINORS ARE OFF unless the club switches them on
-- (Clubs.PhotosInMinorsChats; rule 6, MessagePhotosSend).
-- Deleted for everyone: in a conversation WITHOUT minors the rows go (and the files, unless a report keeps the message);
-- WITH minors they stay, hidden, for the 90 days of the kept copy (MessageKept), and the daily step ChatKeptPurge removes
-- them. A reported message's pictures stay with the report. In S3ReferencedKeysGet: the sweep keeps every file a row names.
CREATE TABLE IF NOT EXISTS `MessagePhotos` (
    `PhotoID`        bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`      bigint(20) UNSIGNED NOT NULL,
    `ConversationID` int(11) UNSIGNED NOT NULL,
    `S3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `SortOrder`      tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`PhotoID`),
    KEY `IX_MessagePhotos_Message` (`MessageID`, `SortOrder`),
    KEY `IX_MessagePhotos_Conversation` (`ConversationID`),
    CONSTRAINT `FK_MessagePhotos_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
