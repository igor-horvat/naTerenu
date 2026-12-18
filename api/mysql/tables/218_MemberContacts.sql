USE `naTerenu`;

-- THE GUARDIANS' NAMES AND CONTACTS AS THE CLUB HAS THEM (PLAN §4.1 step 2, §6): what the
-- secretary typed from the membership form, long before anybody has an account. For an adult
-- member the row is the member's own contact (Relation 'self'). NOT a guardian link: those are
-- `Guardians`, between a person and an account, and the club never writes them.
-- IsPayer marks who the fees are sent to: the treasurer reads ONLY those rows (PLAN §2.1).
-- The whole list of a member is replaced by ClubMemberSave.
CREATE TABLE IF NOT EXISTS `MemberContacts` (
    `ContactID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`   int(11) UNSIGNED NOT NULL,
    `Ord`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `Name`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Relation`   enum('mother','father','legal_guardian','grandmother','grandfather','other','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `Email`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Phone`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IsPayer`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    -- The account whose own contact this row is, once it claimed the member (task 10): that
    -- person changes it at once (MemberContactMineSet). NULL = as the club typed it.
    `UserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ContactID`),
    KEY `IX_MemberContacts_Member` (`MemberID`, `Ord`),
    KEY `IX_MemberContacts_Email` (`Email`),
    KEY `IX_MemberContacts_User` (`UserID`),
    CONSTRAINT `FK_MemberContacts_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
