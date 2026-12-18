USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminDbState`;
DELIMITER $$
CREATE PROCEDURE `AdminDbState`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- The console's Database page (2026-10-13, busLine's AdminDbState): what THIS
    -- database is, for the API to diff against mysql/ on disk (ops/repoScan.ts). Staff
    -- only (115203). Read-only: information_schema and VersionDB.
    --
    -- Result sets NAME THEMSELVES (`_set`) and are read by name: an empty one is dropped.
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115203 AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Every applied row, not just MAX: a gap in the middle is the thing worth seeing.
    SELECT 'version' AS _set, `Version`, `DateLC` FROM VersionDB ORDER BY `Version`;

    -- LAST_ALTERED = when this proc was last CREATEd here. Against the .sql file's mtime
    -- it answers "has the repo moved since the last import".
    SELECT 'routines' AS _set, `ROUTINE_NAME` AS Name, `ROUTINE_TYPE` AS Kind, `LAST_ALTERED` AS LastAltered
    FROM information_schema.ROUTINES
    WHERE `ROUTINE_SCHEMA` = DATABASE()
    ORDER BY `ROUTINE_NAME`;

    -- TABLE_ROWS is InnoDB's estimate, not a count: cheap, and enough to spot an empty
    -- table that should not be.
    SELECT 'tables' AS _set, `TABLE_NAME` AS Name, `TABLE_ROWS` AS ApproxRows, `UPDATE_TIME` AS UpdatedAt
    FROM information_schema.TABLES
    WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_TYPE` = 'BASE TABLE'
    ORDER BY `TABLE_NAME`;

    SELECT
        'counts' AS _set,
        DATABASE()                             AS DbName,
        VERSION()                              AS ServerVersion,
        (SELECT MAX(`Version`) FROM VersionDB) AS VersionDB,
        (SELECT COUNT(*) FROM information_schema.TABLES
            WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_TYPE` = 'BASE TABLE') AS TableCount,
        (SELECT COUNT(*) FROM information_schema.ROUTINES
            WHERE `ROUTINE_SCHEMA` = DATABASE()) AS RoutineCount;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
