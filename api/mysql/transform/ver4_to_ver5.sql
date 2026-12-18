-- naTerenu DB v4 -> v5  GUARDIANS, INVITATIONS AND CLAIMS (task 10; PLAN §3.2, §4.1 steps 4-7, §5.4, §6)
--
-- Adds: MemberInvites (the club's invitation to claim a member record, by e-mail, in a batch),
--       MemberRequests (a guardian's correction of a statutory field; "leave the club").
-- Columns: ClubMembers.ClaimCodeHash / ClaimCodeExpiresAt / ClaimCodeAt (the personal claim code of the
--       printed letter: ONLY ITS KEYED HASH) and PayerUserID (the payer a guardian named; NULL = every
--       guardian); MemberContacts.UserID (the account that owns a contact row, once claimed);
--       Guardians.EndReason; Persons.KeepGuardians / Age18NoticeAt (the rule at 18);
--       Clubs.PreviewSeenAt (the checklist's "preview" line).
-- Enum: Notifications.Type + member_invite, member_request, member_request_decided, guardian_age18.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver4_to_ver5.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice.

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ClubMembers' AND COLUMN_NAME = 'ClaimCodeHash');
SET @sql = IF(@has = 0, 'ALTER TABLE `ClubMembers` ADD COLUMN `ClaimCodeHash` char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL AFTER `PersonID`, ADD COLUMN `ClaimCodeExpiresAt` datetime NULL DEFAULT NULL AFTER `ClaimCodeHash`, ADD COLUMN `ClaimCodeAt` datetime NULL DEFAULT NULL AFTER `ClaimCodeExpiresAt`, ADD COLUMN `PayerUserID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `ClaimCodeAt`, ADD UNIQUE KEY `UK_ClubMembers_ClaimCode` (`ClaimCodeHash`), ADD KEY `IX_ClubMembers_Payer` (`PayerUserID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'MemberContacts' AND COLUMN_NAME = 'UserID');
SET @sql = IF(@has = 0, 'ALTER TABLE `MemberContacts` ADD COLUMN `UserID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `IsPayer`, ADD KEY `IX_MemberContacts_User` (`UserID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Guardians' AND COLUMN_NAME = 'EndReason');
SET @sql = IF(@has = 0, 'ALTER TABLE `Guardians` ADD COLUMN `EndReason` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '''' AFTER `EndedByUserID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Persons' AND COLUMN_NAME = 'KeepGuardians');
SET @sql = IF(@has = 0, 'ALTER TABLE `Persons` ADD COLUMN `KeepGuardians` tinyint(1) UNSIGNED NOT NULL DEFAULT ''0'' AFTER `PhotoS3Key`, ADD COLUMN `Age18NoticeAt` datetime NULL DEFAULT NULL AFTER `KeepGuardians`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Clubs' AND COLUMN_NAME = 'PreviewSeenAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Clubs` ADD COLUMN `PreviewSeenAt` datetime NULL DEFAULT NULL AFTER `PublicPage`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Appended values only: every existing one keeps its position.
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18') NOT NULL;

-- THE CLUB'S INVITATION TO CLAIM A MEMBER RECORD (PLAN §3.2 steps 1, 4 and 5, §4.1 step 4, §6
-- `Invite ... member to claim`; task 10), BY E-MAIL ONLY. (A club ROLE: Invites. A guardian inviting
-- another adult: GuardianInvites.) One row per (member, address): the guardian's e-mail on the
-- record, a second parent, or the member's own address (Relation 'self': an adult member, or a
-- child's own account FROM 16).
--
--   queued    made by the secretary's batch, NOT SENT YET. The worker (MemberInviteWorker, a minute
--             job) sends the queued rows of ACTIVE clubs: in `setup` a batch is PREPARED and waits
--             here until the club goes active (PLAN §3.1 steps 10-11: nothing goes to parents).
--   sending   claimed by the worker (back to queued after 10 minutes)
--   pending   mailed: <web>/invite/<token>, 14 days. ONLY THE TOKEN'S SHA-256 IS STORED, and only
--             from the moment the mail went. An account with that VERIFIED e-mail also gets the
--             alert member_invite ("NK Primjer vas je povezao s članom Luka H.") and CONFIRMS.
--   accepted | declined | revoked (the secretary, or a newer invitation to the same address for
--             the same member) | failed (the mail could not be sent; invite again)
-- THE CLAIM ATTACHES ONLY ON A VERIFIED E-MAIL, never by phone (MemberInviteAttach -> MemberClaimApply).
CREATE TABLE IF NOT EXISTS `MemberInvites` (
    `InviteID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `Email`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The contact's name as the club has it, to greet the person.
    `Name`             varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- What the club's record says the address is: a guardian's relation, or 'self' = the member's own.
    -- A guardian says mama / tata / skrbnik themself when they confirm.
    `Relation`         enum('mother','father','legal_guardian','other','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `TokenHash`        char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Status`           enum('queued','sending','pending','accepted','declined','revoked','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'queued',
    `InvitedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `AcceptedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `AcceptedAt`       datetime NULL DEFAULT NULL,
    `ClaimedAt`        datetime NULL DEFAULT NULL,      -- the worker's claim (sending)
    `SentAt`           datetime NULL DEFAULT NULL,
    `ExpiresAt`        datetime NULL DEFAULT NULL,      -- SentAt + 14 days
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`InviteID`),
    UNIQUE KEY `UK_MemberInvites_TokenHash` (`TokenHash`),
    KEY `IX_MemberInvites_Club` (`ClubID`, `Status`),
    KEY `IX_MemberInvites_Member` (`MemberID`, `Status`),
    KEY `IX_MemberInvites_Email` (`Email`, `Status`),
    KEY `IX_MemberInvites_Status` (`Status`, `InviteID`),
    CONSTRAINT `FK_MemberInvites_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberInvites_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHAT A GUARDIAN (OR THE MEMBER) ASKS THE SECRETARY (PLAN §4.1 steps 5 and 6; task 10):
--   correction  one statutory field of the club's record is wrong (Field: Name | Surname | Oib |
--               BirthDate; NewValue: the value asked for -- FOR THE OIB THE API'S CIPHERTEXT, with
--               its keyed hash in NewHash, exactly as ClubMembers keeps it). The record is the
--               club's: the secretary ACCEPTS (the field changes and MemberChanges logs it) or
--               REFUSES with a reason. One row per field.
--   leave       "leave the club": a request, because the end date is the club's to set. Accepting
--               it is ClubMemberLeftSet (which closes the open request); Field is ''.
-- Status: open | accepted | refused | withdrawn (the asker's account was erased, or the member left).
-- ByName / DecidedByName stay when an account is erased (the club's record of who asked and who decided).
CREATE TABLE IF NOT EXISTS `MemberRequests` (
    `RequestID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Kind`             enum('correction','leave') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Field`            varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NewValue`         varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `NewHash`          char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Note`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','accepted','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecideReason`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DecidedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`RequestID`),
    KEY `IX_MemberRequests_Club` (`ClubID`, `Status`, `RequestID`),
    KEY `IX_MemberRequests_Member` (`MemberID`, `Status`),
    KEY `IX_MemberRequests_By` (`ByUserID`),
    CONSTRAINT `FK_MemberRequests_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 5 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 5);
