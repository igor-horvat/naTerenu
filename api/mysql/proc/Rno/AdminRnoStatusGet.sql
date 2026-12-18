USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminRnoStatusGet`;
DELIMITER $$
CREATE PROCEDURE `AdminRnoStatusGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _Search      VARCHAR(100)       -- an OIB (11 digits) or a part of a name; '' = no rows
)
MyProc:BEGIN
    -- The console's "RNO registar" (PLAN §2.5): when the register was last loaded and by whom,
    -- how many rows we hold, the last loads, and a search in our copy. Users.Role = 0 only.
    -- Codes: 115203.
    -- Sets: status { Listed, Gone, LastAppliedAt, LastFileName, LastBy }, loads (the last 10
    --       applied), rows (the search, at most 50).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mysearch VARCHAR(100) DEFAULT TRIM(IFNULL(_Search, ''));
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'status' AS _set,
        (SELECT COUNT(*) FROM `RnoRegistry` r WHERE r.`Status` = 'listed') AS `Listed`,
        (SELECT COUNT(*) FROM `RnoRegistry` r WHERE r.`Status` = 'gone') AS `Gone`,
        (SELECT l.`AppliedAt` FROM `RnoLoads` l WHERE l.`Status` = 'applied' ORDER BY l.`AppliedAt` DESC, l.`LoadID` DESC LIMIT 1) AS `LastAppliedAt`,
        (SELECT l.`FileName` FROM `RnoLoads` l WHERE l.`Status` = 'applied' ORDER BY l.`AppliedAt` DESC, l.`LoadID` DESC LIMIT 1) AS `LastFileName`,
        (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `RnoLoads` l LEFT JOIN `Users` u ON u.`UserID` = l.`LoadedByUserID`
            WHERE l.`Status` = 'applied' ORDER BY l.`AppliedAt` DESC, l.`LoadID` DESC LIMIT 1) AS `LastBy`;
    SELECT 'loads' AS _set, l.`LoadID`, l.`FileName`, l.`RowsTotal`, l.`RowsBad`, l.`RowsNew`, l.`RowsChanged`, l.`RowsGone`,
        l.`RowsSame`, l.`AppliedAt`, TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, ''))) AS `LoadedBy`
        FROM `RnoLoads` l LEFT JOIN `Users` u ON u.`UserID` = l.`LoadedByUserID`
        WHERE l.`Status` = 'applied' ORDER BY l.`AppliedAt` DESC, l.`LoadID` DESC LIMIT 10;
    SELECT 'rows' AS _set, r.`Oib`, r.`RnoNumber`, r.`Name`, r.`Address`, r.`PostalCode`, r.`City`, r.`LegalForm`, r.`Status`,
        r.`LoadedAt`, r.`GoneAt`,
        (SELECT c.`ClubID` FROM `Clubs` c WHERE c.`Oib` = r.`Oib` LIMIT 1) AS `ClubID`
        FROM `RnoRegistry` r
        WHERE mysearch <> '' AND ((mysearch REGEXP '^[0-9]{11}$' AND r.`Oib` = mysearch)
              OR (mysearch NOT REGEXP '^[0-9]{11}$' AND CHAR_LENGTH(mysearch) >= 3 AND r.`Name` LIKE CONCAT('%', REPLACE(REPLACE(mysearch, '%', '\\%'), '_', '\\_'), '%')))
        ORDER BY r.`Name` LIMIT 50;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
