USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSportsList`;
DELIMITER $$
CREATE PROCEDURE `AdminSportsList`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN'S SPORTS (task 69; the console's Sportovi, beside Referentni podaci): every sport, the inactive too, with
    -- the Pravilnik's class (NN 27/2026, Prilog I) and whether it was confirmed there, the aliases the fold also knows,
    -- and how many sections use it. Users.Role 0 only (our admin), as the other club procs of the console.
    -- Codes: 115203.
    -- Sets: sports { SportID, Code, NameHr, NameEn, Kind, MedicalMonths, MedicalClass, ClassConfirmed, Aliases, SortOrder,
    --       Active, Sections, Clubs }.
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'sports' AS _set, sp.`SportID`, sp.`Code`, sp.`NameHr`, sp.`NameEn`, sp.`Kind`, sp.`MedicalMonths`, sp.`MedicalClass`,
           sp.`ClassConfirmed`, sp.`Aliases`, sp.`SortOrder`, sp.`Active`,
           (SELECT COUNT(*) FROM `Sections` s WHERE s.`SportID` = sp.`SportID`) AS `Sections`,
           (SELECT COUNT(DISTINCT s.`ClubID`) FROM `Sections` s WHERE s.`SportID` = sp.`SportID` AND s.`Active` = 1) AS `Clubs`
        FROM `Sports` sp ORDER BY sp.`SortOrder`, sp.`NameHr`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
