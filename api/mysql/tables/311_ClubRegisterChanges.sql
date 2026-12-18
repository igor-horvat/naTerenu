USE `naTerenu`;

-- A CHANGE THE REGISTERS MUST BE TOLD OF (task 25; PLAN §4.16 "changes to the Registar udruga within 60 days and to the RNO within
-- 7 working days (raised when the president, the address or the name changes)"): ONE ROW PER CHANGE, written IN THE SAME CALL as
-- the change by ClubRegisterChangeNote -- from ClubUpdate (LegalName = the name; Address / PostalCode / City = the address) and
-- ClubRoleAdd / ClubRoleRemove (a president's role) -- and ONLY in an ACTIVE or PAUSED club (data typed in setup is the club's
-- first entry, not a change). The obligations fill turns a day's changes into one registry_change and one rno_change.
--   Field       name | address | president
--   OldValue / NewValue   what it was and became (the president: the person's name; '' = none) -- the club's record
--   ChangedOn   Zagreb's day of the change (the registers' deadlines count from the DECISION: the board's note says so)
-- Erase: ByUserID cleared, the names stay (the club's history, as the register keeps it).
CREATE TABLE IF NOT EXISTS `ClubRegisterChanges` (
    `ChangeID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`       int(11) UNSIGNED NOT NULL,
    `Field`        enum('name','address','president') COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldValue`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NewValue`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChangedOn`    date NOT NULL,
    `ChangedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ChangeID`),
    KEY `IX_ClubRegisterChanges_Club` (`ClubID`, `ChangedOn`),
    KEY `IX_ClubRegisterChanges_By` (`ByUserID`),
    CONSTRAINT `FK_ClubRegisterChanges_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
