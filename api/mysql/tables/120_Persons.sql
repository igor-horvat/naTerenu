USE `naTerenu`;

-- PERSONS (PLAN §2.1, §5.1, §6; People ported from weAndMe, without the household): ONE ROW PER HUMAN.
--   * an adult with an account: UserID set. EVERY ACCOUNT HAS ITS OWN PERSON (PersonEnsureMember,
--     called by every proc that makes a Users row); its Name / Surname follow the account
--     (PersonAccountSync).
--   * a child without an account: UserID NULL. Its adults are Guardians rows, one per (child,
--     adult). From 16 the child may get an own account, which ATTACHES TO THIS ROW (UserID is
--     set; nothing is copied -- GuardianInvites.Kind 'own_account').
-- A club's member record (ClubMembers, task 08) points at a person; the person belongs to the
-- child's guardians (or to the adult), never to a club.
--
-- There is no family or household record (PLAN §8 decision 9), and no soft delete: a child
-- that no guardian, no account and no club record points at is ERASED (PersonEraseIfOrphan).
-- Who may read or change a person: PersonAccessCheck, the one rule.
CREATE TABLE IF NOT EXISTS `Persons` (
    `PersonID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    -- The account of this person; NULL = a child without one. One person per account.
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`            varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Surname`         varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- A calendar day. NULL for an adult who never said. A child added by a guardian must
    -- have one: "own account only from 16" is computed from it.
    `BirthDate`       date NULL DEFAULT NULL,
    `Sex`             enum('','m','f') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- A private S3 key under persons/ (S3ReferencedKeysGet lists it). Never a client string.
    `PhotoS3Key`      varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    -- THE RULE AT 18 (PLAN §3.2 step 5, §9 question 10; task 10): 1 = the member said the guardians
    -- stay after 18 (PersonKeepGuardiansSet); Age18NoticeAt = the 30-days-before notice went out.
    `KeepGuardians`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Age18NoticeAt`   datetime NULL DEFAULT NULL,
    -- Who made the row (a guardian adding a child; the account itself). SET NULL on erase.
    `CreatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PersonID`),
    UNIQUE KEY `UK_Persons_User` (`UserID`),
    KEY `IX_Persons_Creator` (`CreatedByUserID`),
    CONSTRAINT `FK_Persons_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_Persons_Creator`
        FOREIGN KEY (`CreatedByUserID`) REFERENCES `Users` (`UserID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
