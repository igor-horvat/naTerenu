USE `naTerenu`;

-- A MATCH'S RESULT (task 73; PLAN §4.20 step 4, §6 `MatchResult`) -- KEPT APART FROM THE LADDER: task 74's tournaments write theirs
-- here too (`Context` 'tournament', RefID = TournamentMatches.MatchID, side 1 = Entry1, side 2 = Entry2).
-- Two sides, 1 and 2, which the context names (the ladder: 1 the challenger, 2 the challenged). THE FORM
-- AS TENNIS WRITES IT (matchResultRules.ts scoreCheck = the proc MatchScoreCheck, held together on random scores): `Kind` 'sets' --
-- best of three, each set 6:0-6:4, 7:5 or 7:6, the third a set or a SUPER TIE-BREAK (10:8, 11:9 ...), `Sets` the games as JSON
-- [[6,4],[3,6],[10,8]] from side 1's view; 'walkover' (no sets: the side that came wins); 'retired' (the sets so far, the last one
-- unfinished, and `RetiredSide`). `ScoreText` is the line shown ("6:4 3:6 10:8", "w.o.", "6:4 2:1 pred.").
-- ONE SIDE ENTERS IT, THE OTHER CONFIRMS WITHIN 48 HOURS (`ConfirmBy`, UTC); no answer = confirmed by the daily step ('timeout'); a
-- side may dispute it with a reason, and the board decides (upheld, replaced by its score -- the old row 'replaced', a new one --,
-- or void). The board's own entry is confirmed at once. The names are "who did it" as shown, "Bivši korisnik" after an erase.
CREATE TABLE IF NOT EXISTS `MatchResults` (
    `ResultID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Context`            enum('ladder','tournament') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ladder',
    `RefID`              int(11) UNSIGNED NOT NULL,
    `Kind`               enum('sets','walkover','retired') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'sets',
    `Sets`               json NULL DEFAULT NULL,
    `ScoreText`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WinnerSide`         tinyint(3) UNSIGNED NOT NULL,
    `RetiredSide`        tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Status`             enum('pending','confirmed','disputed','replaced','void') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `EnteredSide`        tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ConfirmBy`          datetime NULL DEFAULT NULL,
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedHow`       enum('player','timeout','board') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DisputedAt`         datetime NULL DEFAULT NULL,
    `DisputedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `DisputedByName`     varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DisputeReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`          datetime NULL DEFAULT NULL,
    `DecidedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Decision`           enum('upheld','replaced','void') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DecisionNote`       varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ResultID`),
    KEY `IX_MatchResults_Ref` (`Context`, `RefID`),
    KEY `IX_MatchResults_Club` (`ClubID`, `Status`),
    KEY `IX_MatchResults_Pending` (`Status`, `ConfirmBy`),
    KEY `IX_MatchResults_Entered` (`EnteredByUserID`),
    KEY `IX_MatchResults_Confirmed` (`ConfirmedByUserID`),
    KEY `IX_MatchResults_Disputed` (`DisputedByUserID`),
    KEY `IX_MatchResults_Decided` (`DecidedByUserID`),
    CONSTRAINT `FK_MatchResults_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
