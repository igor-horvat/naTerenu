USE `naTerenu`;

-- A MEMBER'S CARD (clanska iskaznica; PLAN §4.23, §6 `MemberCard`; task 78): what the QR code of a member's card stands for.
-- ONE ROW PER CARD EVER MADE, never deleted while the member is: a cancelled card stays, so a code shown later says
-- "ponistena" and the club sees which card was cancelled, when and by whom.
--   Kind = 'app'     the card in the app (Moje: Clanska iskaznica): its code CHANGES every 30 seconds on the phone
--                    (HMAC-SHA-256 of the time with the card's key: common rules in cards/cardRules.ts, the app's twin
--                    utils/cardCode.ts), so a screenshot stops working within two minutes. At most ONE ACTIVE per member
--                    (MemberCardIssue under the member's row lock); "Obnovi" cancels it ('renewed') and the next read makes another.
--   Kind = 'print'   a printed card for a child without a phone: its code is FIXED (a MAC of the ref), so it works until
--                    the card is cancelled; printing again cancels the old one ('reprint') and numbers the new one (PrintNo).
--   Ref              16 characters of Crockford base32 (80 random bits): THE ONLY THING THE QR CODE NAMES. No name, no
--                    member number, no OIB, no date of birth, no health or money data is in a code; a stranger's camera
--                    shows a line of letters and opens nothing (the code is not a link).
--   SecretEnc        the card's 32-byte key, ENCRYPTED with the field key (common/crypto/fieldCrypto.ts, context
--                    'card:<Ref>': a key copied to another card's row does not open): the API decrypts it only into the answer of the card's holder (own, a guardian, a
--                    helper) or of a coach / the board who may take the sheet the member is on. Never exported, never logged.
--   IssuedBy*, CancelledBy*   who made it / cancelled it (the name stays when the account is erased: the club's record).
--   CancelReason     lost (izgubljena) | reprint (tiskana ponovno) | renewed (obnovljena u aplikaciji) | left (clan otisao)
-- Writers: MemberCardIssue, MemberCardCancel (procs in mysql/proc/Cards/; each asks the holder or the board, then ClubWriteCheck).
CREATE TABLE IF NOT EXISTS `MemberCards` (
    `CardID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `MemberID`          int(11) UNSIGNED NOT NULL,
    `Kind`              enum('app','print') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Ref`               char(16) COLLATE utf8mb4_unicode_ci NOT NULL,
    `SecretEnc`         varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `PrintNo`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Status`            enum('active','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `IssuedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IssuedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CancelledByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledAt`       datetime NULL DEFAULT NULL,
    `CancelReason`      enum('','lost','reprint','renewed','left') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`CardID`),
    UNIQUE KEY `UK_MemberCards_Ref` (`Ref`),
    KEY `IX_MemberCards_Member` (`MemberID`, `Kind`, `Status`),
    KEY `IX_MemberCards_Club` (`ClubID`, `Status`),
    KEY `IX_MemberCards_Issued` (`IssuedByUserID`),
    KEY `IX_MemberCards_Cancelled` (`CancelledByUserID`),
    CONSTRAINT `FK_MemberCards_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberCards_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
