USE `naTerenu`;

-- INVITATIONS TO A CLUB ROLE (PLAN §3.1 steps 3, 5, 6; §6 `Invite`; iZgrada's rules, the invite
-- table ported from weAndMe), BY E-MAIL ONLY. (An invitation to claim a member -- §6 "member to
-- claim" -- is task 10; a guardian's invitation is GuardianInvites.)
--
-- An invite exists only when NO VERIFIED ACCOUNT has the e-mail: such an account gets the role
-- AT ONCE, with an alert and a mail (ClubRoleInvite). Otherwise the API mails
-- <web>/invite/<token> (14 days; a new invitation for the same address, club and role revokes
-- the pending one). THE ROLE ATTACHES ONLY ON A VERIFIED E-MAIL (InvitesAttachForUser, from
-- UserVerifyEmailToken and InviteSignUp) -- also when the person signs up without the link --
-- and InviteAccept (signed in) only for the account with that verified e-mail. NEVER BY PHONE.
--
-- TokenHash: SHA-256 (hex) of the token, never the token itself.
-- GroupIDs: the groups a coach's or a team manager's role will cover, as '3,5' ('' for the
-- board's roles). Checked against the club when the invitation is made AND when it attaches
-- (a group deleted meanwhile is skipped).
CREATE TABLE IF NOT EXISTS `Invites` (
    `InviteID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Email`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Name`             varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Role`             enum('president','treasurer','secretary','coach','team_manager') COLLATE utf8mb4_unicode_ci NOT NULL,
    `GroupIDs`         varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TokenHash`        char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`           enum('pending','accepted','revoked') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `InvitedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `AcceptedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `AcceptedAt`       datetime NULL DEFAULT NULL,
    `ExpiresAt`        datetime NOT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`InviteID`),
    UNIQUE KEY `UK_Invites_TokenHash` (`TokenHash`),
    KEY `IX_Invites_Club` (`ClubID`, `Status`),
    KEY `IX_Invites_Email` (`Email`, `Status`),
    CONSTRAINT `FK_Invites_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
