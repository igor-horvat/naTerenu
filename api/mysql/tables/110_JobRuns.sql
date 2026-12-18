USE `naTerenu`;

-- THE DAILY STEPS' LOCK AND RECORD (common/jobs; iZgrada's JobRuns): one row per step and day.
-- A process claims the day with ONE statement (JobRunClaim: an INSERT the primary key lets
-- through once, or taking over a run that has been "running" for an hour -- its process
-- died), so two API processes starting together run the step once. A forced run (the
-- console's "run now") claims the same row again unless it is running right now -- every
-- step is idempotent on its own.
--   RunDate   the step's day: today in Zagreb, or the "as of" day of a test run (code profile)
--   Status    running | done | failed; Runs counts the runs of that day; Summary the last counts
--   RunBy     host:pid of the process that ran it last
-- No person, no club.
CREATE TABLE IF NOT EXISTS `JobRuns` (
    `JobKey`     varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
    `RunDate`    date NOT NULL,
    `Status`     enum('running','done','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'running',
    `Forced`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Runs`       int(11) UNSIGNED NOT NULL DEFAULT '1',
    `RunBy`      varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `FinishedAt` datetime NULL DEFAULT NULL,
    `Summary`    json NULL DEFAULT NULL,
    PRIMARY KEY (`JobKey`, `RunDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
