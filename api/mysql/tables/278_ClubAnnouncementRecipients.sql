USE `naTerenu`;

-- WHO AN ANNOUNCEMENT WENT TO, AND "SEEN BY" (task 19; PLAN §4.10 steps 2-3, §6 `AnnouncementSeen`): one row per person,
-- fixed when it is sent by ClubAnnouncementAudienceFill (THE ONE AUDIENCE RULE) -- never re-worked when a roster changes.
--   UserID      an account (the in-app alert `announcement`, the push when the person's switch is on), or
--   ContactID   a contact the club typed on a member's record (MemberContacts) with an e-mail and NO account anywhere: mail
--               only, once per address ("poslano e-poštom" in the seen-by list)
--   Kinds       how they are in the audience: parent (a guardian, full) / helper (pratnja) / player (the member's own
--               account) / coach / board / contact
--   Via         the members through whom they were reached: [{ PersonID, Name, Relation }] (Relation 'self' = their own
--               record) -- what "mama · Luka Horvat" is drawn from; never a contact detail
--   Push        1 = the alert was pushed (ClubAnnouncementPrefs.PushOn, on unless switched off)
--   MailState   off (the person switched announcements' mail off; never for an important one) | noEmail | queued | sending |
--               sent | failed | dropped (withdrawn, or the club stopped being active, before it went)
--   SeenAt      the first time the app opened it (ClubAnnouncementSeenSet) -- what the sender's "seen by" shows
-- The table IS the plan's AnnouncementSeen: one row per recipient, its SeenAt the mark. An erase deletes the account's rows.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementRecipients` (
    `RecipientID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ContactID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `Kinds`           set('parent','helper','player','coach','board','contact') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Via`             json NULL,
    `Push`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MailState`       enum('off','noEmail','queued','sending','sent','failed','dropped') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'noEmail',
    `MailClaimedAt`   datetime NULL DEFAULT NULL,
    `MailedAt`        datetime NULL DEFAULT NULL,
    `SeenAt`          datetime NULL DEFAULT NULL,
    PRIMARY KEY (`RecipientID`),
    UNIQUE KEY `UK_ClubAnnouncementRecipients_User` (`AnnouncementID`, `UserID`),
    UNIQUE KEY `UK_ClubAnnouncementRecipients_Contact` (`AnnouncementID`, `ContactID`),
    KEY `IX_ClubAnnouncementRecipients_Mine` (`UserID`, `AnnouncementID`),
    KEY `IX_ClubAnnouncementRecipients_Mail` (`MailState`, `RecipientID`),
    KEY `IX_ClubAnnouncementRecipients_ContactID` (`ContactID`),
    CONSTRAINT `FK_ClubAnnouncementRecipients_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubAnnouncementRecipients_Contacts`
        FOREIGN KEY (`ContactID`) REFERENCES `MemberContacts` (`ContactID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
