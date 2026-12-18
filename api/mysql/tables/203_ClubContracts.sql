USE `naTerenu`;

-- Our contract with a club (PLAN §3.1 step 3, §6): the data processing agreement (DPA) and the
-- plan's terms. OUR ADMIN ONLY (AdminContract* procs, Users.Role = 0, audited). The signed PDF
-- is a private file under contracts/<ContractID>/ (S3; disk in the code profile), streamed only
-- through the API.
CREATE TABLE IF NOT EXISTS `ClubContracts` (
    `ContractID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `Kind`            enum('dpa','terms','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'dpa',
    `Status`          enum('draft','signed','ended') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `SignedOn`        date NULL DEFAULT NULL,
    `EndedOn`         date NULL DEFAULT NULL,
    -- Who signed for the club, as written on the paper.
    `SignedByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PlanTerms`       varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Notes`           varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FileS3Key`       varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `FileName`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ContractID`),
    KEY `IX_ClubContracts_Club` (`ClubID`, `Status`),
    CONSTRAINT `FK_ClubContracts_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
