USE `naTerenu`;

-- A VOLUNTEER ON AN ACTION (prijava; PLAN §4.28 steps 2-5, §6 `VolunteerSignup`; task 83): ONE ROW PER ACTION AND VOLUNTEER (signing
-- up again after a withdrawal brings the row back to 'signed'). Kept: the club's evidence of who volunteered where.
--   Status   signed (waits for the board or the leader) | accepted | declined (DecideNote) | withdrawn (by the volunteer or the
--            family) | removed (by the board; or a criminal-record ban took them off an action with children: no reason stored) |
--            cancelled (the action was cancelled)
--   WantsContract     the volunteer asked for a written contract (Zakon o volonterstvu čl. 26(3) "kad volonter to zahtijeva")
--   THE SIGNED CONTRACT, kept with the volunteer (čl. 26, 27): the scan's S3 key (volunteer-contracts/<ClubID>/<uuid>, private,
--   only through the API; S3ReferencedKeysGet lists it), its name, type, size, SHA-256, the day it was signed, who stored it.
--   Why a written contract is required is worked out, never stored (volunteerRules.ts contractReasons = VolunteerSignupFill).
-- Writers: VolunteerSignUp, ClubVolunteerDecide (also the board's put-on), VolunteerWithdraw, ClubVolunteerContractSave,
-- ClubVolunteerActionStatus (cancelled), VolunteerBanEnforce (removed).
CREATE TABLE IF NOT EXISTS `VolunteerSignups` (
    `SignupID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `ActionID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`       int(11) UNSIGNED NOT NULL,
    `Status`            enum('signed','accepted','declined','withdrawn','removed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'signed',
    `WantsContract`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `SignedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `SignedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DecidedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`         datetime NULL DEFAULT NULL,
    `DecideNote`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractS3Key`     varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ContractName`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractType`      varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractSize`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ContractSha256`    char(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractSignedOn`  date NULL DEFAULT NULL,
    `ContractByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ContractByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`SignupID`),
    UNIQUE KEY `UK_VolunteerSignups_One` (`ActionID`, `VolunteerID`),
    KEY `IX_VolunteerSignups_Volunteer` (`VolunteerID`, `Status`),
    KEY `IX_VolunteerSignups_Club` (`ClubID`, `Status`),
    KEY `IX_VolunteerSignups_Signed` (`SignedByUserID`),
    KEY `IX_VolunteerSignups_Decided` (`DecidedByUserID`),
    KEY `IX_VolunteerSignups_Contract` (`ContractByUserID`),
    CONSTRAINT `FK_VolunteerSignups_Actions`
        FOREIGN KEY (`ActionID`) REFERENCES `VolunteerActions` (`ActionID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VolunteerSignups_Volunteers`
        FOREIGN KEY (`VolunteerID`) REFERENCES `Volunteers` (`VolunteerID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
