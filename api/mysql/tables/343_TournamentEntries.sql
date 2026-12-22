USE `naTerenu`;

-- AN ENTRY IN AN EVENT (task 74; PLAN §4.21 step 2, §6 `Entry`): one side of the draw -- a player (singles) or a pair (doubles).
-- TournamentEnter writes it: a member enters themselves, a FULL guardian their child (never a helper), the board any current
-- member or A GUEST BY NAME (`Guest` / `PartnerGuest` 1: a typed name, no member record, charged to nobody). `Name` and `PartnerName`
-- are the names shown in the draw, frozen at entering (the club's members see them in the app, never the site). A DOUBLES ENTRY
-- NAMES THE PARTNER, WHO CONFIRMS: `Status` 'partner' until the partner's own account or a full guardian answers (TournamentPartner
-- Answer: 'entered', or 'declined'); an entry the board makes, or one whose maker acts for both players, stands at once. Only
-- 'entered' entries go into the draw. `Seed` 1..k (TournamentSeedsSet: by hand, or the order of a ladder of task 73). THE FEE
-- (`FeeCents`, frozen from the event) is a charge on each member player's account once the entry stands (`ChargeID`,
-- `PartnerChargeID`); withdrawn while entries are open the charges go (CourtChargeDrop), later the board decides (waive or not).
-- 'withdrawn' keeps who, when and why (`WithdrawnReason`). A member is in at most one live entry ('partner' / 'entered') of an
-- event -- as the player or the partner -- checked under the event's row lock. An erase: the names of the erased account's own
-- records become "Bivši korisnik", their member ids cleared; who entered, answered or withdrew loses the id, the name "Bivši korisnik".
CREATE TABLE IF NOT EXISTS `TournamentEntries` (
    `EntryID`                  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TournamentEventID`        int(11) UNSIGNED NOT NULL,
    `TournamentID`             int(11) UNSIGNED NOT NULL,
    `ClubID`                   int(11) UNSIGNED NOT NULL,
    `MemberID`                 int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`                     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Guest`                    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PartnerMemberID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `PartnerName`              varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PartnerGuest`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Status`                   enum('partner','entered','declined','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'entered',
    `Seed`                     tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `FeeCents`                 int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ChargeID`                 int(11) UNSIGNED NULL DEFAULT NULL,
    `PartnerChargeID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Source`                   enum('member','board') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `EnteredByUserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`                datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `PartnerAnsweredAt`        datetime NULL DEFAULT NULL,
    `PartnerAnsweredByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `PartnerAnsweredByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawnAt`              datetime NULL DEFAULT NULL,
    `WithdrawnByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnByName`          varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawnReason`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`                   timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`EntryID`),
    KEY `IX_TournamentEntries_Event` (`TournamentEventID`, `Status`),
    KEY `IX_TournamentEntries_Tournament` (`TournamentID`),
    KEY `IX_TournamentEntries_Club` (`ClubID`),
    KEY `IX_TournamentEntries_Member` (`MemberID`),
    KEY `IX_TournamentEntries_Partner` (`PartnerMemberID`),
    KEY `IX_TournamentEntries_Entered` (`EnteredByUserID`),
    KEY `IX_TournamentEntries_Answered` (`PartnerAnsweredByUserID`),
    KEY `IX_TournamentEntries_Withdrawn` (`WithdrawnByUserID`),
    KEY `IX_TournamentEntries_Charge` (`ChargeID`),
    KEY `IX_TournamentEntries_PartnerCharge` (`PartnerChargeID`),
    CONSTRAINT `FK_TournamentEntries_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEntries_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEntries_Partners`
        FOREIGN KEY (`PartnerMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
