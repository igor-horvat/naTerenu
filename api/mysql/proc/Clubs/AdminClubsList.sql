USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubsList`;
DELIMITER $$
CREATE PROCEDURE `AdminClubsList`(
    IN _AdminUserID INT UNSIGNED,
    IN _Search      VARCHAR(100),      -- '' = all; matches the names, the slug, the OIB, the city
    IN _Status      VARCHAR(10)        -- '' = all
)
MyProc:BEGIN
    -- The console's Klubovi (our admin, Users.Role 0 or the admin-area role 1 to read).
    -- Codes: 115203.
    -- Sets: clubs (ClubID, ShortName, LegalName, Oib, Slug, City, Status, StatusAt, PlanID,
    --       Roles (active role rows), Presidents (names), HasDpa, CreatedAt).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mylike VARCHAR(110) DEFAULT '';
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole > 1 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylike = CONCAT('%', REPLACE(REPLACE(TRIM(IFNULL(_Search, '')), '%', '\\%'), '_', '\\_'), '%');
    SELECT 'clubs' AS _set, c.`ClubID`, c.`ShortName`, c.`LegalName`, c.`Oib`, c.`Slug`, c.`City`, c.`Status`, c.`StatusAt`, c.`PlanID`,
        (SELECT COUNT(*) FROM `ClubRoles` r WHERE r.`ClubID` = c.`ClubID` AND r.`Active` = 1) AS `Roles`,
        (SELECT IFNULL(GROUP_CONCAT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) ORDER BY r.`ClubRoleID` SEPARATOR ', '), '')
            FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
            WHERE r.`ClubID` = c.`ClubID` AND r.`Role` = 'president' AND r.`Active` = 1) AS `Presidents`,
        EXISTS (SELECT 1 FROM `ClubContracts` k WHERE k.`ClubID` = c.`ClubID` AND k.`Kind` = 'dpa' AND k.`Status` = 'signed') AS `HasDpa`,
        c.`CreatedAt`
        FROM `Clubs` c
        WHERE (IFNULL(_Status, '') = '' OR c.`Status` = _Status)
          AND (TRIM(IFNULL(_Search, '')) = '' OR c.`ShortName` LIKE mylike OR c.`LegalName` LIKE mylike
               OR c.`Slug` LIKE mylike OR c.`Oib` LIKE mylike OR c.`City` LIKE mylike)
        ORDER BY c.`ClubID` DESC
        LIMIT 500;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
