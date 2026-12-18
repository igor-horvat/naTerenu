USE `weAndMe`;

-- Module `messages` (DB 50). The pictures of a 'photos' message, 1 to 10 per send,
-- in the order they were picked. PRIVATE S3 objects under messages/<HouseholdID>/,
-- streamed by GET /messages/photos/:PhotoID only to a member of that conversation
-- (MessagePhotoGet) -- the key never leaves the API.
--
-- Deleted for everyone: the rows go (MessageDelete returns the keys and the API
-- deletes the files). Listed in S3ReferencedKeysGet, so the orphan sweep keeps every
-- file a row still names; erase collects the keys of what goes with the person.
CREATE TABLE `MessagePhotos` (
    `PhotoID`        bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`      bigint(20) UNSIGNED NOT NULL,
    `ConversationID` int(11) UNSIGNED NOT NULL,
    `S3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `SortOrder`      tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PhotoID`),
    KEY `IDX_MessagePhotos_Message` (`MessageID`, `SortOrder`),
    KEY `IDX_MessagePhotos_Conversation` (`ConversationID`),
    CONSTRAINT `FK_MessagePhotos_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
