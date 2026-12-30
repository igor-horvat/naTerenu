USE `naTerenu`;

-- PROXIES (punomoći; task 82, PLAN §4.27 step 4): ONLY WHERE THE STATUTE ALLOWS THEM (Assemblies.ProxiesAllowed, copied at the call).
-- Who for whom, for this session only: the principal (on the roll, with the right, voting themself: Casts self) and the holder
-- (on the roll with the right, not the principal, holding fewer than the statute's ProxyLimit, having given no proxy of their
-- own). THE SIGNED PAPER IS A FILE (required; private, `assemblies/<ClubID>/<uuid>.<ext>`, its SHA-256 in the chain's `proxy`
-- event). One active proxy per principal. Withdrawn by the principal in the app or by the board (WithdrawnHow), which counts for
-- every round opened after it; a principal who is present votes themself. Added by the president, the secretary or the session's
-- desk. The names stay when an account is erased.
CREATE TABLE IF NOT EXISTS `AssemblyProxies` (
    `ProxyID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`              int(11) UNSIGNED NOT NULL,
    `PrincipalMemberID`   int(11) UNSIGNED NOT NULL,
    `HolderMemberID`      int(11) UNSIGNED NOT NULL,
    `S3Key`               varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`            varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`           int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Sha256`              char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `Status`              enum('active','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `Live`                tinyint(1) UNSIGNED NULL DEFAULT '1',
    `AddedByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`             datetime NOT NULL,
    `WithdrawnByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawnAt`         datetime NULL DEFAULT NULL,
    `WithdrawnHow`        enum('','member','board') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ProxyID`),
    UNIQUE KEY `UK_AssemblyProxies_Live` (`VoteID`, `PrincipalMemberID`, `Live`),
    KEY `IX_AssemblyProxies_Holder` (`VoteID`, `HolderMemberID`),
    KEY `IX_AssemblyProxies_Principal` (`PrincipalMemberID`),
    KEY `IX_AssemblyProxies_HolderMember` (`HolderMemberID`),
    KEY `IX_AssemblyProxies_AddedBy` (`AddedByUserID`),
    KEY `IX_AssemblyProxies_WithdrawnBy` (`WithdrawnByUserID`),
    CONSTRAINT `FK_AssemblyProxies_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyProxies_Principal`
        FOREIGN KEY (`PrincipalMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyProxies_Holder`
        FOREIGN KEY (`HolderMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
