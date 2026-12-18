USE `naTerenu`;

-- GUARDIAN INVITATIONS (PLAN §3.2 steps 4-5, §6; the mechanics ported from weAndMe: its household
-- invitation -- docs/reference/ -- and nothing else of the household), BY E-MAIL ONLY:
--   guardian     a GUARDIAN (level full) invites another adult for ONE OR SEVERAL of their
--                children, with the relation and the level. It makes one Guardians row per child.
--   own_account  a guardian invites the CHILD'S OWN e-mail: the account attaches to the
--                existing person (Persons.UserID). ONLY FROM 16 (Zakon o provedbi GDPR čl. 19):
--                refused when the invitation is made and again when it is taken (117307).
--
-- <web>/invite/<token>, 14 days; a new invitation from the same sender to the same address
-- revokes the pending one. ONLY THE TOKEN'S SHA-256 IS STORED (TokenHash): the API makes the
-- token, mails it once and hands the procs the hash, so a database dump holds no working link.
-- THE LINK ATTACHES ONLY ON A VERIFIED E-MAIL, never by phone:
--   * no account: the site's page sets a password (InviteSignUp: the token was mailed to the
--     address, so it proves it) and the link is made at once;
--   * an existing account with that verified e-mail gets the alert guardian_invite and
--     CONFIRMS (GuardianInviteDecide, or InviteAccept with the token). Nothing attaches unasked.
CREATE TABLE IF NOT EXISTS `GuardianInvites` (
    `InviteID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Kind`             enum('guardian','own_account') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'guardian',
    `Email`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The name the inviter typed, to greet the person and to show in the list.
    `Name`             varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- What the link will say (ignored for own_account).
    `Relation`         enum('mother','father','legal_guardian','grandmother','grandfather','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `Level`            enum('full','helper') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'helper',
    `TokenHash`        char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`           enum('pending','accepted','declined','revoked') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `InvitedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `AcceptedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `AcceptedAt`       datetime NULL DEFAULT NULL,
    `ExpiresAt`        datetime NOT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`InviteID`),
    UNIQUE KEY `UK_GuardianInvites_TokenHash` (`TokenHash`),
    KEY `IX_GuardianInvites_Email` (`Email`, `Status`),
    KEY `IX_GuardianInvites_By` (`InvitedByUserID`, `Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
