USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SportsList`;
DELIMITER $$
CREATE PROCEDURE `SportsList`()
MyProc:BEGIN
    -- THE SPORTS LIST (task 69, PLAN §4.17), for anybody signed in: Prijava kluba's "Koji sport?", the sections' picker.
    -- Only the active sports, in the list's order; kind 'other' (Ostalo) last, where the club types its own name.
    -- Sets: sports { SportID, Code, NameHr, NameEn, Kind, MedicalMonths, SortOrder }.
    SELECT 'sports' AS _set, sp.`SportID`, sp.`Code`, sp.`NameHr`, sp.`NameEn`, sp.`Kind`, sp.`MedicalMonths`, sp.`SortOrder`
        FROM `Sports` sp WHERE sp.`Active` = 1 ORDER BY sp.`SortOrder`, sp.`NameHr`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
