USE `naTerenu`;

-- GUARDIAN LINKS (PLAN §2.1, §3.2 step 4, §6; decided 11.11.2026): ONE ROW PER (child person,
-- adult user). Each adult is tied to each child separately -- mum, dad, perhaps a grandmother
-- or a grandfather. Two adults of one child share ONLY that child: each sees the child's other
-- adults by name and relation, never their contacts and never their other children.
--
--   Relation  mother | father | legal_guardian | grandmother | grandfather | other
--   Level     full   = GUARDIAN (roditelj, skrbnik): everything for the child, and inviting
--                      the child's other adults. mother / father / legal_guardian default to it.
--             helper = PRATNJA: schedule, RSVP, attendance, announcements. No consents, no
--                      fees, no health data, no chats; cannot invite. The others default to it.
--
-- The rules (Guardian* procs; api/CLAUDE.md "Persons and guardian links"):
--   * unique per pair; a link that ended (EndedAt) is the same row, re-opened when added again;
--   * AT MOST 6 ACTIVE PER CHILD (GuardianAttach is the one place that adds a row);
--   * whoever adds a child is its first guardian (full);
--   * a guardian removes a helper, changes a helper's level, and removes themself; a guardian
--     CANNOT remove another guardian (our admin can, audited; the secretary's route is task 10);
--   * when the child's last GUARDIAN (full) goes, the helpers' links end too and a person that
--     nothing else points at is erased (PersonEraseIfOrphan).
CREATE TABLE IF NOT EXISTS `Guardians` (
    `GuardianID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ChildPersonID`  int(11) UNSIGNED NOT NULL,
    `AdultUserID`    int(11) UNSIGNED NOT NULL,
    `Relation`       enum('mother','father','legal_guardian','grandmother','grandfather','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Level`          enum('full','helper') COLLATE utf8mb4_unicode_ci NOT NULL,
    -- Who made the link: the adult themself (added the child, accepted an invitation whose
    -- sender is here), or NULL once that account is erased.
    `AddedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- NULL = active. Set when the link ends; the row stays (who was tied to the child, when).
    `EndedAt`        datetime NULL DEFAULT NULL,
    `EndedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    -- Why it ended, when somebody else ended it: the secretary's written request (task 10), 'age18'.
    `EndReason`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`GuardianID`),
    UNIQUE KEY `UK_Guardians_Pair` (`ChildPersonID`, `AdultUserID`),
    KEY `IX_Guardians_Adult` (`AdultUserID`, `EndedAt`),
    CONSTRAINT `FK_Guardians_Persons`
        FOREIGN KEY (`ChildPersonID`) REFERENCES `Persons` (`PersonID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Guardians_Users`
        FOREIGN KEY (`AdultUserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
