USE `naTerenu`;

-- THE AUDIT OF THE STATUTORY FIELDS (PLAN §6 `MemberChange`; task 08): every change of a member's
-- Name, Surname, Oib, BirthDate, JoinedDate, Category or LeftDate is one row: the field, the old
-- and the new value, who and when. Append-only: nothing updates or deletes a row (an erased
-- account loses only its ByUserID; ByName stays, as the club's record of who kept its list).
-- For Field 'Oib' the two values are CIPHERTEXT (the same context as ClubMembers.OibEnc): the API
-- opens them for the president and the secretary, who are the only ones who get this log.
-- Written only by ClubMemberSave and ClubMemberLeftSet.
CREATE TABLE IF NOT EXISTS `MemberChanges` (
    `ChangeID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`   int(11) UNSIGNED NOT NULL,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Field`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldValue`   varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `NewValue`   varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ChangeID`),
    KEY `IX_MemberChanges_Member` (`MemberID`, `ChangeID`),
    KEY `IX_MemberChanges_By` (`ByUserID`),
    CONSTRAINT `FK_MemberChanges_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
