USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubRequestsList`;
DELIMITER $$
CREATE PROCEDURE `AdminClubRequestsList`(
    IN _AdminUserID INT UNSIGNED,
    IN _Status      VARCHAR(10)        -- open | approved | refused | withdrawn | '' = all
)
MyProc:BEGIN
    -- The console's "Zahtjevi klubova" (PLAN §2.5): the open ones first, then the newest.
    -- Users.Role = 0 only. At most 500 rows.
    -- Codes: 115203.
    -- Sets (task 69: SportsHr / SportsEn, the sports asked for): requests { RequestID, ClubID, Oib, LegalName, ShortName, City, RoleClaimed, Status,
    --       InRegistry, HasDpa, AskerName, AskerEmail, CreatedAt, DecidedAt }, counts { Open }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'requests' AS _set, q.`RequestID`, q.`ClubID`, q.`Oib`, q.`LegalName`, q.`ShortName`, q.`City`, q.`RoleClaimed`,
        q.`Status`, q.`InRegistry`,
        IF(EXISTS (SELECT 1 FROM `ClubContracts` k WHERE k.`ClubID` = q.`ClubID` AND k.`Kind` = 'dpa' AND k.`Status` = 'signed'
                   AND k.`FileS3Key` IS NOT NULL), 1, 0) AS `HasDpa`,
        TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, ''))) AS `AskerName`, IFNULL(u.`Email`, '') AS `AskerEmail`,
        q.`CreatedAt`, q.`DecidedAt`,
        (SELECT IFNULL(GROUP_CONCAT(IF(sp.`Kind` = 'other', rs.`Name`, sp.`NameHr`) ORDER BY sp.`SortOrder`, rs.`Name` SEPARATOR ', '), '')
            FROM `ClubRequestSports` rs INNER JOIN `Sports` sp ON sp.`SportID` = rs.`SportID`
            WHERE rs.`RequestID` = q.`RequestID`) AS `SportsHr`,
        (SELECT IFNULL(GROUP_CONCAT(IF(sp.`Kind` = 'other', rs.`Name`, sp.`NameEn`) ORDER BY sp.`SortOrder`, rs.`Name` SEPARATOR ', '), '')
            FROM `ClubRequestSports` rs INNER JOIN `Sports` sp ON sp.`SportID` = rs.`SportID`
            WHERE rs.`RequestID` = q.`RequestID`) AS `SportsEn`
        FROM `ClubRequests` q LEFT JOIN `Users` u ON u.`UserID` = q.`UserID`
        WHERE IFNULL(_Status, '') = '' OR q.`Status` = _Status
        ORDER BY (q.`Status` = 'open') DESC, q.`CreatedAt` DESC, q.`RequestID` DESC
        LIMIT 500;
    SELECT 'counts' AS _set, (SELECT COUNT(*) FROM `ClubRequests` q WHERE q.`Status` = 'open') AS `Open`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
