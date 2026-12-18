USE `naTerenu`;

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
