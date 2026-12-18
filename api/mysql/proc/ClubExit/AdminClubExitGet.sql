USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubExitGet`;
DELIMITER $$
CREATE PROCEDURE `AdminClubExitGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN's panel on a club's page (task 26): the closing request and the club's exports (status, size, downloads) -- never the
    -- file (a ZIP is its president's: our admin cannot download one) and never what is in it.
    -- Our admin (Role 0) only (115203).  Sets: closure (the latest request), exports.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT u.`Role` INTO mysysrole FROM `Users` u WHERE u.`UserID` = _AdminUserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'closure' AS _set, k.`ClosureID`, k.`Status`, k.`Reason`, k.`AskedByName`, k.`AskedAt`, k.`ExportID`, x.`Status` AS `ExportStatus`,
        k.`WithdrawnAt`, k.`ClosedAt`
    FROM `ClubClosures` k LEFT JOIN `ClubExports` x ON x.`ExportID` = k.`ExportID`
    WHERE k.`ClubID` = _ClubID ORDER BY k.`ClosureID` DESC LIMIT 1;
    SELECT 'exports' AS _set, x.`ExportID`, x.`Kind`, x.`WithSensitive`, x.`Status`, x.`RequestedByName`, x.`RequestedAt`, x.`ReadyAt`, x.`ExpiresAt`,
        x.`SizeBytes`, x.`Downloads`, x.`ErrorCode`
    FROM `ClubExports` x WHERE x.`ClubID` = _ClubID ORDER BY x.`ExportID` DESC LIMIT 20;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
