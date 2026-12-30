USE `naTerenu`;

-- WHO SITS ON THE CLUB'S BOARD AND SUPERVISORY BOARD (task 80; PLAN §4.25 step 4: the roll of a body's vote): member records of the
-- club, kept by the president or the secretary (ClubBodyMembersSet). The assembly needs no list: it is every member. NOT a club role
-- (ClubRoles are the app's: who may do what); a member of the upravni odbor need not have an account. A row is never deleted:
-- taking somebody off sets ToDate (the day they left the body), so who sat there on a day stays readable.
--   in the body on day D:  FromDate <= D AND (ToDate IS NULL OR ToDate > D)
-- Who added or ended a row keeps the name when the account is erased.
CREATE TABLE IF NOT EXISTS `ClubBodyMembers` (
    `BodyMemberID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Body`             enum('board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `FromDate`         date NOT NULL,
    `ToDate`           date NULL DEFAULT NULL,
    `AddedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`          datetime NOT NULL,
    `EndedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EndedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EndedAt`          datetime NULL DEFAULT NULL,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BodyMemberID`),
    KEY `IX_ClubBodyMembers_Body` (`ClubID`, `Body`, `ToDate`),
    KEY `IX_ClubBodyMembers_Member` (`MemberID`),
    KEY `IX_ClubBodyMembers_AddedBy` (`AddedByUserID`),
    KEY `IX_ClubBodyMembers_EndedBy` (`EndedByUserID`),
    CONSTRAINT `FK_ClubBodyMembers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubBodyMembers_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
