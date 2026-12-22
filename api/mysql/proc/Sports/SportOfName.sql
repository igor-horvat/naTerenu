USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SportOfName`;
DELIMITER $$
CREATE PROCEDURE `SportOfName`(
    IN  _Name    VARCHAR(60),
    OUT _SportID INT UNSIGNED       -- 0 = no sport of the list has that name (it is Ostalo's)
)
MyProc:BEGIN
    -- INTERNAL (task 69, PLAN §4.17): the sport of the list a typed name means. The name is FOLDED as onboardingRules.ts
    -- foldText folds it (lower case, c-caron c-acute d-stroke s-caron z-caron to their letters, everything but a-z 0-9
    -- dropped: "Stolni tenis" -> stolnitenis) and matched against an ACTIVE sport's Code, its folded Croatian and English
    -- names and its Aliases (comma separated, folded). A sport of kind 'other' (Ostalo) never matches: a name that matches
    -- nothing is Ostalo's, with the name kept. The same expression is in the transform ver20_to_ver21 and SportsPick
    -- (sports.spec.ts holds all three to foldText).
    DECLARE myfolded VARCHAR(60) DEFAULT '';
    SET _SportID = 0;
    SET myfolded = REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(IFNULL(_Name, ''))), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '');
    IF myfolded = '' THEN
        LEAVE MyProc;
    END IF;
    SELECT sp.`SportID` INTO _SportID FROM `Sports` sp
        WHERE sp.`Active` = 1 AND sp.`Kind` <> 'other'
          AND (sp.`Code` = myfolded
               OR REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(sp.`NameHr`)), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '') = myfolded
               OR REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(sp.`NameEn`)), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '') = myfolded
               OR FIND_IN_SET(myfolded, sp.`Aliases`) > 0)
        ORDER BY sp.`SortOrder`, sp.`SportID` LIMIT 1;
    SET _SportID = IFNULL(_SportID, 0);
END $$

DELIMITER ;
