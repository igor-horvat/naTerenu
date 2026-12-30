USE `naTerenu`;

-- A VOLUNTEER ACTION (volonterska akcija; PLAN §4.28 step 1, §6 `VolunteerAction`; task 83): what the club asks volunteers for --
-- a tournament's desk, a camp's helpers, a long-term helper of a coach. Made by the president or the secretary (the console's
-- Volonteri), never deleted: a cancelled one stays with its reason (the club's evidence, Pravilnik NN 109/2021 čl. 6).
--   StartsOn / EndsOn          the days (Zagreb's calendar); StartTime / EndTime the daily window in Zagreb's wall-clock time
--                              (NULL = not set). AN EDUCATIONAL action has both, inside 06:00-23:00 (Zakon o volonterstvu čl. 13(3)).
--   Needed                     how many people (0 = no number)
--   LeaderUserID / LeaderName  the action's leader: an account the club knows (ClubPeopleFill); enters the hours. NULL = the board.
--   LongTerm        dugotrajno: at least twice a month through at least three months without a break (čl. 3(2))
--   WithChildren    with children, persons with disabilities, the elderly or the sick (čl. 10(1), 26(3)): a written contract, and
--                   the club's criminal-record check before a volunteer is accepted (PLAN §4.13, §4.28 step 4)
--   Abroad + AbroadRegion       organised from here, done abroad (čl. 26(3)); the region as the report lists it (eu = the EU
--                   without Croatia, europe = Europe outside the EU, africa, asia, other)
--   MinorsAccompanied           an adult of the club goes with minors (čl. 12(5)): a minor abroad only with it
--   HigherRisk      increased risk for life and health (čl. 26(3)): never a minor (čl. 12(2), (5))
--   Educational + EduBasis      odgoj za volontiranje for children under 15 (čl. 13(1)), with its basis typed (the agreement with a
--                   school or the competent body's consent)
--   Service         the kind of service for the report's section 3: administrative | intellectual | social | physical | other
--   Status          open (sign-up open until EndsOn) | closed (no more sign-ups) | cancelled (CancelReason; everyone told)
-- Writers: ClubVolunteerActionSave, ClubVolunteerActionStatus (mysql/proc/Volunteers/).
CREATE TABLE IF NOT EXISTS `VolunteerActions` (
    `ActionID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `Title`             varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `What`              varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Expected`          varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Place`             varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartsOn`          date NOT NULL,
    `StartTime`         time NULL DEFAULT NULL,
    `EndsOn`            date NOT NULL,
    `EndTime`           time NULL DEFAULT NULL,
    `Needed`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `LeaderUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `LeaderName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LongTerm`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithChildren`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Abroad`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `AbroadRegion`      enum('','eu','europe','africa','asia','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MinorsAccompanied` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `HigherRisk`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Educational`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EduBasis`          varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Service`           enum('administrative','intellectual','social','physical','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'physical',
    `Status`            enum('open','closed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CancelReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ChangedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChangedAt`         datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ActionID`),
    KEY `IX_VolunteerActions_Club` (`ClubID`, `Status`, `EndsOn`),
    KEY `IX_VolunteerActions_Leader` (`LeaderUserID`),
    KEY `IX_VolunteerActions_Created` (`CreatedByUserID`),
    KEY `IX_VolunteerActions_Changed` (`ChangedByUserID`),
    CONSTRAINT `FK_VolunteerActions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
