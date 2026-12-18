USE `naTerenu`;
DROP PROCEDURE IF EXISTS `JobRunsHealthGet`;
DELIMITER $$
CREATE PROCEDURE `JobRunsHealthGet`()
MyProc:BEGIN
    -- The health check's look at the DAILY STEPS (GET /check and GET /check/health, task 27; RUNBOOK-environments.md §7):
    -- the latest finished run (which step, its day, when -- as a UTC instant and its age in seconds, worked out here so
    -- neither the server's nor Node's time zone shifts it) and the steps whose latest run of today or yesterday FAILED
    -- with no later day done. Public through the API (no person, no club, no counts). Sets: last, failing.
    SELECT 'last' AS _set, j.`JobKey`, DATE_FORMAT(j.`RunDate`, '%Y-%m-%d') AS RunDate,
           DATE_FORMAT(UTC_TIMESTAMP() - INTERVAL TIMESTAMPDIFF(SECOND, j.`FinishedAt`, NOW()) SECOND, '%Y-%m-%dT%H:%i:%sZ') AS FinishedAtUtc,
           CAST(GREATEST(TIMESTAMPDIFF(SECOND, j.`FinishedAt`, NOW()), 0) AS UNSIGNED) AS AgeSeconds
      FROM `JobRuns` j
     WHERE j.`Status` = 'done' AND j.`FinishedAt` IS NOT NULL
     ORDER BY j.`FinishedAt` DESC
     LIMIT 1;
    SELECT 'failing' AS _set, j.`JobKey`, DATE_FORMAT(j.`RunDate`, '%Y-%m-%d') AS RunDate
      FROM `JobRuns` j
     WHERE j.`Status` = 'failed'
       AND j.`RunDate` >= CURDATE() - INTERVAL 1 DAY
       AND NOT EXISTS (SELECT 1 FROM `JobRuns` d WHERE d.`JobKey` = j.`JobKey` AND d.`Status` = 'done' AND d.`RunDate` > j.`RunDate`)
     ORDER BY j.`JobKey`, j.`RunDate`;
END$$
DELIMITER ;
