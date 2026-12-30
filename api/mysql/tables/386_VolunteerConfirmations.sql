USE `naTerenu`;

-- A CONFIRMATION OF VOLUNTEERING (potvrda o volontiranju; PLAN §4.28 step 8, §6 `VolunteerConfirmation`; task 83): asked for by the
-- volunteer or a child's full guardian in the app (Status asked), or made by the board without a request (long-term volunteering is owed
-- one: Zakon o volonterstvu čl. 34(7)); ISSUED by the president or the secretary, its numbers taken at that moment (the confirmed
-- hours, the actions, the training, the signer: čl. 34(1), (2)), so the PDF drawn later says what was confirmed then. Never deleted:
-- the yearly report counts the issued ones (Pravilnik NN 109/2021: "Ukupan broj izdanih potvrda o volontiranju").
--   FromDay / ToDay   the period (both NULL = everything so far)
--   Minutes, Actions, Training, SignerName, SignerRole   the snapshot at issuing (Actions: the actions' titles and what was done)
-- Writers: VolunteerConfirmationAsk, ClubVolunteerConfirmationIssue (mysql/proc/Volunteers/).
CREATE TABLE IF NOT EXISTS `VolunteerConfirmations` (
    `ConfirmationID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`     int(11) UNSIGNED NOT NULL,
    `FromDay`         date NULL DEFAULT NULL,
    `ToDay`           date NULL DEFAULT NULL,
    `Status`          enum('asked','issued') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'asked',
    `Minutes`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Actions`         varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Training`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignerName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignerRole`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AskedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AskedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AskedAt`         datetime NULL DEFAULT NULL,
    `IssuedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IssuedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ConfirmationID`),
    KEY `IX_VolunteerConfirmations_Volunteer` (`VolunteerID`, `Status`),
    KEY `IX_VolunteerConfirmations_Club` (`ClubID`, `Status`, `IssuedAt`),
    KEY `IX_VolunteerConfirmations_Asked` (`AskedByUserID`),
    KEY `IX_VolunteerConfirmations_Issued` (`IssuedByUserID`),
    CONSTRAINT `FK_VolunteerConfirmations_Volunteers`
        FOREIGN KEY (`VolunteerID`) REFERENCES `Volunteers` (`VolunteerID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
