USE `naTerenu`;

-- WHAT A GUARDIAN (OR THE MEMBER) ASKS THE SECRETARY (PLAN §4.1 steps 5 and 6; task 10):
--   correction  one statutory field of the club's record is wrong (Field: Name | Surname | Oib |
--               BirthDate; NewValue: the value asked for -- FOR THE OIB THE API'S CIPHERTEXT, with
--               its keyed hash in NewHash, exactly as ClubMembers keeps it). The record is the
--               club's: the secretary ACCEPTS (the field changes and MemberChanges logs it) or
--               REFUSES with a reason. One row per field.
--   leave       "leave the club": a request, because the end date is the club's to set. Accepting
--               it is ClubMemberLeftSet (which closes the open request); Field is ''.
-- Status: open | accepted | refused | withdrawn (the asker's account was erased, or the member left).
-- ByName / DecidedByName stay when an account is erased (the club's record of who asked and who decided).
CREATE TABLE IF NOT EXISTS `MemberRequests` (
    `RequestID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Kind`             enum('correction','leave') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Field`            varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NewValue`         varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `NewHash`          char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Note`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','accepted','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecideReason`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DecidedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`RequestID`),
    KEY `IX_MemberRequests_Club` (`ClubID`, `Status`, `RequestID`),
    KEY `IX_MemberRequests_Member` (`MemberID`, `Status`),
    KEY `IX_MemberRequests_By` (`ByUserID`),
    CONSTRAINT `FK_MemberRequests_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
