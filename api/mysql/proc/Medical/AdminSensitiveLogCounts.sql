USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSensitiveLogCounts`;
DELIMITER $$
CREATE PROCEDURE `AdminSensitiveLogCounts`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN'S VIEW OF A CLUB'S SENSITIVE-DATA LOG (PLAN §5.8 "our admin (counts only)"; task 20): how many rows per
    -- month, kind and action over the last 12 months -- NO name, no member, no date of an exam; it never reads
    -- MedicalChecks (our admin's procs never touch the sensitive tables: bin/CheckSensitiveProcs.sh). Our admin (Role 0)
    -- only (115203). Sets: months [{ Month, Kind, Action, Rows, Subjects }], totals { Rows, LastAt }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT u.`Role` INTO mysysrole FROM `Users` u WHERE u.`UserID` = _AdminUserID AND u.`DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'months' AS _set, DATE_FORMAT(l.`At`, '%Y-%m') AS `Month`, l.`Kind`, l.`Action`, COUNT(*) AS `Rows`, CAST(SUM(l.`Subjects`) AS UNSIGNED) AS `Subjects`
        FROM `SensitiveAccessLog` l
        WHERE l.`ClubID` = _ClubID AND l.`At` >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
        GROUP BY DATE_FORMAT(l.`At`, '%Y-%m'), l.`Kind`, l.`Action`
        ORDER BY `Month` DESC, l.`Kind`, l.`Action`;
    SELECT 'totals' AS _set,
        (SELECT COUNT(*) FROM `SensitiveAccessLog` l WHERE l.`ClubID` = _ClubID) AS `Rows`,
        (SELECT MAX(l.`At`) FROM `SensitiveAccessLog` l WHERE l.`ClubID` = _ClubID) AS `LastAt`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
