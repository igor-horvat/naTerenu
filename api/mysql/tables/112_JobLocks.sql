USE `naTerenu`;

-- THE MINUTE JOBS' LOCK (common/jobs; PLAN §5.11: a worker with a lock, one instance per
-- profile): one row per job. A tick claims the job with ONE UPDATE (JobLockClaim) that only
-- passes when nobody holds it or the holder's lease ran out (its process died), so of two API
-- processes only one runs a queue or a poller in a given minute.
-- JobLockRelease records how it ended and frees it.
--   LockedBy     host:pid holding it ('' = free); LockedUntil the lease's end (UTC)
--   LastStatus   done | failed (the last finished run); LastSummary its counts
-- No person, no club.
CREATE TABLE IF NOT EXISTS `JobLocks` (
    `JobKey`         varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
    `LockedBy`       varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LockedUntil`    datetime NULL DEFAULT NULL,
    `Runs`           int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LastStartedAt`  datetime NULL DEFAULT NULL,
    `LastFinishedAt` datetime NULL DEFAULT NULL,
    `LastStatus`     enum('','done','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LastSummary`    json NULL DEFAULT NULL,
    PRIMARY KEY (`JobKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
