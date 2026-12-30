USE `naTerenu`;

-- A CLUB'S VOLUNTEER (volonter; PLAN §4.28 step 2, §6 `Volunteer`; task 83): ONE ROW PER CLUB AND PERSON, made at the first sign-up
-- or when the board adds the person. Part of the organizer's own records (Pravilnik NN 109/2021 čl. 6): kept when an account goes.
--   Kind = member    a member of the club (MemberID): the member's own account (Persons.UserID) or a full guardian acts for them;
--                    the record's BirthDate / Sex win over the copies here when it has them (VolunteerFill)
--          adult     an account the club knows that is not a member (a parent, a grandmother, a role holder): UserID
--          outside   a person from outside, added by the board: no account, no contact kept (the board knows them); signs on paper
--   Name, Surname        a copy for the club's records (the confirmation, the contract, the report's count)
--   BirthDate, Sex       what the report needs (the age band, Ž / M; '' = not stated) and the age rule (Zakon o volonterstvu čl. 12, 13)
--   ForeignCitizen       1 = not a Croatian citizen: a written contract (čl. 26(3)); the report's "Stranci"
--   PaperConsentOn       the day the parent's SIGNED PAPER consent of a minor reached the club (čl. 12(1), 13(2)), recorded by the
--                        board -- beside a full guardian's tap in the app (MemberConsents 'volunteering')
-- Writers: VolunteerEnsure (internal), ClubVolunteerAdd, ClubVolunteerSave (mysql/proc/Volunteers/).
CREATE TABLE IF NOT EXISTS `Volunteers` (
    `VolunteerID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`               int(11) UNSIGNED NOT NULL,
    `Kind`                 enum('member','adult','outside') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `UserID`               int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`                 varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Surname`              varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BirthDate`            date NULL DEFAULT NULL,
    `Sex`                  enum('','m','f') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ForeignCitizen`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PaperConsentOn`       date NULL DEFAULT NULL,
    `PaperConsentByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `PaperConsentByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`            datetime NULL DEFAULT NULL,
    PRIMARY KEY (`VolunteerID`),
    UNIQUE KEY `UK_Volunteers_Member` (`ClubID`, `MemberID`),
    UNIQUE KEY `UK_Volunteers_User` (`ClubID`, `UserID`),
    KEY `IX_Volunteers_MemberID` (`MemberID`),
    KEY `IX_Volunteers_UserID` (`UserID`),
    KEY `IX_Volunteers_Added` (`AddedByUserID`),
    KEY `IX_Volunteers_PaperBy` (`PaperConsentByUserID`),
    CONSTRAINT `FK_Volunteers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Volunteers_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
