USE `naTerenu`;

-- WHO PAYS FOR WHOM, LEARNED (PLAN §4.5 step 2, §6 `PayerHint`; task 14): when a bank line is
-- matched to a member -- by its exact reference, or because the treasurer accepted or picked --
-- the payer's IBAN (its keyed hash: FieldCrypto, scope payer-iban:<ClubID>; the IBAN itself is not
-- kept here) and name (as printed, and folded: NameKey) are remembered for that member. A later
-- line WITHOUT a reference from the same IBAN (else the same name) is then SUGGESTED for that
-- member -- never matched without a click. One row per (club, IBAN hash or name, member); Uses and
-- LastAt rank them. Written by PayerHintLearn only.
CREATE TABLE IF NOT EXISTS `PayerHints` (
    `HintID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `IbanHash`    char(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PayerName`   varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NameKey`     varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MemberID`    int(11) UNSIGNED NOT NULL,
    `Uses`        int(11) UNSIGNED NOT NULL DEFAULT '1',
    `LastAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`HintID`),
    UNIQUE KEY `UK_PayerHints` (`ClubID`, `IbanHash`, `NameKey`, `MemberID`),
    KEY `IX_PayerHints_Name` (`ClubID`, `NameKey`),
    KEY `IX_PayerHints_Member` (`MemberID`),
    CONSTRAINT `FK_PayerHints_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_PayerHints_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
