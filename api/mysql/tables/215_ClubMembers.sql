USE `naTerenu`;

-- A MEMBER RECORD (PLAN §4.0, §4.1, §4.2, §6 `ClubMember`; task 08): THE CLUB'S OWN RECORD OF A
-- PERSON. The club is its controller; fees, the calendar, the chats and the medical dates hang on
-- it. It is NOT the person: `Persons` belongs to the child's guardians (or to the adult member),
-- and PersonID ties the two when the record is claimed (task 10; the demo seed links its own).
-- A club never sees a child's other clubs through it.
--
-- THE STATUTORY FIELDS (Zakon o udrugama čl. 12, the members list): Name, Surname, the OIB,
-- BirthDate, JoinedDate, Category, LeftDate. Every change of one of them is a MemberChanges row.
--
-- THE OIB IS NEVER STORED READABLE (PLAN §5.7): OibEnc is the API's ciphertext
-- (common/crypto/fieldCrypto.ts, context 'member-oib:<ClubID>'), OibHash the keyed hash in the same
-- scope -- what finds a duplicate in the club (the UNIQUE key; several NULLs are allowed) and what
-- the import (task 09) matches on. The procs hand OibEnc only to the president and the secretary.
--
-- MemberNo is the club's own number: the next free one from MemberCounters, never reused (the row
-- of a member who left stays, with LeftDate and LeftReason).
-- Missing data blocks nothing (PLAN §4.2): OIB, BirthDate, JoinedDate and the address may be empty,
-- and the list of members says how many are.
CREATE TABLE IF NOT EXISTS `ClubMembers` (
    `MemberID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberNo`         int(11) UNSIGNED NOT NULL,
    `Name`             varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Surname`          varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OibEnc`           varchar(160) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `OibHash`          char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `BirthDate`        date NULL DEFAULT NULL,
    `Sex`              enum('','m','f') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Address`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `JoinedDate`       date NULL DEFAULT NULL,
    -- redovni / podupirući / počasni / član tijela (PLAN §6).
    `Category`         enum('active','supporting','honorary','executive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `LeftDate`         date NULL DEFAULT NULL,
    `LeftReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The claim: the person this record is about. NULL = not claimed. The person is never the club's.
    `PersonID`         int(11) UNSIGNED NULL DEFAULT NULL,
    -- THE CLAIM CODE of the printed letter (PLAN §3.2 step 2; task 10): ONLY ITS KEYED HASH (the API's
    -- hashField, scope 'claim-code'), with an expiry. A used code is cleared; a new letter replaces it.
    `ClaimCodeHash`      char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ClaimCodeExpiresAt` datetime NULL DEFAULT NULL,
    `ClaimCodeAt`        datetime NULL DEFAULT NULL,
    -- THE PAYER a guardian named (who may be a helper): NULL = every guardian (MemberPayersGet).
    `PayerUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `Note`             varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`MemberID`),
    UNIQUE KEY `UK_ClubMembers_No` (`ClubID`, `MemberNo`),
    UNIQUE KEY `UK_ClubMembers_Oib` (`ClubID`, `OibHash`),
    KEY `IX_ClubMembers_Name` (`ClubID`, `Surname`, `Name`),
    KEY `IX_ClubMembers_Person` (`PersonID`),
    UNIQUE KEY `UK_ClubMembers_ClaimCode` (`ClaimCodeHash`),
    KEY `IX_ClubMembers_Payer` (`PayerUserID`),
    CONSTRAINT `FK_ClubMembers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubMembers_Persons`
        FOREIGN KEY (`PersonID`) REFERENCES `Persons` (`PersonID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
