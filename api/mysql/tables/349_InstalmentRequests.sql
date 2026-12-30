USE `naTerenu`;

-- A PAYER ASKS FOR INSTALMENTS (zahtjev za obročnu otplatu; PLAN §4.22 step 3; task 77): "a parent can ask for instalments; the club
-- decides". One OPEN request per charge. The treasurer or the president either SPLITS the charge (ClubChargeInstalmentsSet with
-- the request: approved, its parts as they decided -- the number asked is a wish, not a rule) or REFUSES it with a note the asker
-- reads. The asker may withdraw it while it is open. The asker gets the alert `instalment_decided`; the board `instalment_asked`.
--   Parts     how many the payer asks for (2-12)
--   Note      the payer's words (at most 300), shown to the treasurer and the president only
--   DecisionNote  the board's answer (a refusal needs one), shown to the asker
-- Written by InstalmentRequestAdd, InstalmentRequestWithdraw, ClubInstalmentRequestDecide and ClubChargeInstalmentsSet. Never
-- deleted (an erased asker's id is cleared, the name becomes "Bivši korisnik": the club's record of what it decided).
CREATE TABLE IF NOT EXISTS `InstalmentRequests` (
    `RequestID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `Parts`            tinyint(3) UNSIGNED NOT NULL,
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','approved','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `AskedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `AskedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `DecisionNote`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Live`             tinyint(1) GENERATED ALWAYS AS (IF(`Status` = 'open', 1, NULL)) STORED,
    PRIMARY KEY (`RequestID`),
    UNIQUE KEY `UK_InstalmentRequests_Open` (`ChargeID`, `Live`),
    KEY `IX_InstalmentRequests_Club` (`ClubID`, `Status`, `CreatedAt`),
    KEY `IX_InstalmentRequests_Member` (`MemberID`),
    KEY `IX_InstalmentRequests_Asked` (`AskedByUserID`),
    CONSTRAINT `FK_InstalmentRequests_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_InstalmentRequests_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
