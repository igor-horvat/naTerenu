USE `naTerenu`;

-- A TEAM'S MATCH (task 79; PLAN §4.24, §6 `TeamMatch`): THE MATCH PART OF AN OCCURRENCE of a calendar event of kind 'match' (task 16)
-- whose groups are of a TEAM sport (task 69's Sports.Kind 'team'): keyed like its RSVP and its attendance sheet, by (EventID, OccurDate
-- = the occurrence's ORIGINAL day). The event keeps what it already had (the opponent, the place, the start, the meet time, a
-- cancellation); this row adds what only a match has. MADE THE FIRST TIME SOMEBODY WRITES ONE (TeamMatchEnsure: the squad, the lineup,
-- a tap, the details, a result by hand) or by the fixtures' import; before that the match is read with the defaults.
-- KEPT APART FROM THE RACKET CLUBS' MatchResults / TournamentMatches (tasks 73, 74): nothing here points there or back.
--   SportCode       the sport of the event's first group's section, FROZEN when the row is made (teamMatchRules.ts sportRulesOf:
--                   one of the six with a lineup, else the plain list)
--   Venue           home | away | neutral          Competition   "1. HNL U11, 5. kolo" ('' = none)
--   Periods / PeriodMinutes   how this match is played (a youth match plays shorter): from the sport's, 1-4 x 5-60; volleyball's
--                   Periods is the sets (3 or 5), its minutes 0
--   Status          planned | live (a tap came) | finished (the end tapped, or a result typed by hand); a cancellation is the event's
--   OurScore / TheirScore / ScoreText   the score: from the taps (TeamMatchScoreFill, ScoreSource 'live') unless typed (ScoreSource
--                   'hand': it wins until it is cleared); ScoreText the sets' points of volleyball ("25:21 18:25 15:9")
--   SquadSentAt     the call went to the squad's adults ("Pošalji poziv"; TeamMatchCallSend); the members see the squad from then
--   LineupShow      when the players see the lineup: manual (when the coach shows it: LineupShownAt) | now | meet (from the meet
--                   time) | start (from the start); the coaches and the board always see it
--   ScorerUserID / ScorerName / ScorerSince   ONE PERSON TAPS THE MATCH: the first tap claims it, another takes it over on purpose
--   StartedAt / FinishedAt   the first tap's and the end's instants (UTC)
--   FinishedToldAt  the result went to the squad's adults once (match_result)
--   Source          app | csv (made by the fixtures' import)
CREATE TABLE IF NOT EXISTS `TeamMatches` (
    `TeamMatchID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `EventID`            int(11) UNSIGNED NOT NULL,
    `OccurDate`          date NOT NULL,
    `SportCode`          varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Venue`              enum('home','away','neutral') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'home',
    `Competition`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Periods`            tinyint(3) UNSIGNED NOT NULL DEFAULT '2',
    `PeriodMinutes`      tinyint(3) UNSIGNED NOT NULL DEFAULT '45',
    `Status`             enum('planned','live','finished') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'planned',
    `OurScore`           smallint(5) UNSIGNED NULL DEFAULT NULL,
    `TheirScore`         smallint(5) UNSIGNED NULL DEFAULT NULL,
    `ScoreText`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScoreSource`        enum('','live','hand') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SquadSentAt`        datetime NULL DEFAULT NULL,
    `SquadSentByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `SquadSentByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LineupShow`         enum('manual','now','meet','start') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual',
    `LineupShownAt`      datetime NULL DEFAULT NULL,
    `ScorerUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ScorerName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScorerSince`        datetime(3) NULL DEFAULT NULL,
    `StartedAt`          datetime(3) NULL DEFAULT NULL,
    `FinishedAt`         datetime(3) NULL DEFAULT NULL,
    `FinishedToldAt`     datetime NULL DEFAULT NULL,
    `Source`             enum('app','csv') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'app',
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TeamMatchID`),
    UNIQUE KEY `UK_TeamMatches_Occurrence` (`EventID`, `OccurDate`),
    KEY `IX_TeamMatches_Club` (`ClubID`, `OccurDate`),
    KEY `IX_TeamMatches_Scorer` (`ScorerUserID`),
    KEY `IX_TeamMatches_SentBy` (`SquadSentByUserID`),
    KEY `IX_TeamMatches_CreatedBy` (`CreatedByUserID`),
    CONSTRAINT `FK_TeamMatches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TeamMatches_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
