USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VersionDBGet`;
DELIMITER $$
CREATE PROCEDURE `VersionDBGet`()
MyProc:BEGIN
    -- The schema version this database is at (VersionDB). The public GET /health calls
    -- it (task 30, weAndMe's, from myTasks): it answers only when the database is up, the
    -- tables are built and the procs are in, which is what "db: true" means there. Reads
    -- nothing about users or clubs.
    DECLARE mycode INT DEFAULT 0;

    SELECT 'version' AS _set, IFNULL(MAX(`Version`), 0) AS `Version`
        FROM `VersionDB`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
