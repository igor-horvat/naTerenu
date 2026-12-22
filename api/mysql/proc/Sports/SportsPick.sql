USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SportsPick`;
DELIMITER $$
CREATE PROCEDURE `SportsPick`(
    IN  _Sports JSON,               -- [{"SportID": 7, "Name": ""}, {"SportID": 17, "Name": "Šah"}]; NULL = none (an older client)
    OUT _Code   INT
)
MyProc:BEGIN
    -- INTERNAL (task 69, PLAN §3.1 step 1 "Koji sport?", §4.17): THE SPORTS A NEW CLUB ASKED FOR, read into tmpSportsPick
    -- (SportID, Name, Kind, MedicalMonths, SortOrder) for ClubRequestCreate and AdminClubCreate. Each must be an ACTIVE sport
    -- of the list; one of kind 'other' (Ostalo) needs the name the club typed (2 to 60 characters), and a typed name that
    -- is a sport of the list (SportOfName's fold: "tenis", "Mali nogomet") is that sport. A sport of the list carries no
    -- name. Twice the same is once. At most 10. Nothing chosen is allowed (the club adds its sections later).
    -- Codes (in _Code, 0 = fine): 118031 not a sport of the list, or not active | 118032 Ostalo without its name (2..60) |
    --        118033 more than 10.
    DECLARE myn INT DEFAULT 0;
    SET _Code = 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpSportsRaw`;
    CREATE TEMPORARY TABLE `tmpSportsRaw` (
        `Pos`     INT UNSIGNED NOT NULL PRIMARY KEY,
        `SportID` INT UNSIGNED NULL,
        `Name`    VARCHAR(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Folded`  VARCHAR(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''
    ) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpSportsPick`;
    CREATE TEMPORARY TABLE `tmpSportsPick` (
        `SportID`       INT UNSIGNED NOT NULL,
        `Name`          VARCHAR(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Kind`          VARCHAR(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `MedicalMonths` TINYINT UNSIGNED NOT NULL DEFAULT 12,
        `SortOrder`     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`SportID`, `Name`)
    ) ENGINE=MEMORY;
    IF _Sports IS NULL THEN
        LEAVE MyProc;
    END IF;
    IF JSON_TYPE(_Sports) <> 'ARRAY' THEN
        SET _Code = 118031; LEAVE MyProc;
    END IF;
    IF JSON_LENGTH(_Sports) > 10 THEN
        SET _Code = 118033; LEAVE MyProc;
    END IF;
    INSERT INTO `tmpSportsRaw` (`Pos`, `SportID`, `Name`)
        SELECT j.`Pos`, j.`SportID`, LEFT(TRIM(IFNULL(j.`Name`, '')), 200)
        FROM JSON_TABLE(_Sports, '$[*]' COLUMNS (`Pos` FOR ORDINALITY, `SportID` INT UNSIGNED PATH '$.SportID' NULL ON ERROR,
                                                 `Name` VARCHAR(200) PATH '$.Name' NULL ON ERROR)) j;
    SELECT COUNT(*) INTO myn FROM `tmpSportsRaw` r
        LEFT JOIN `Sports` sp ON sp.`SportID` = r.`SportID` AND sp.`Active` = 1
        WHERE sp.`SportID` IS NULL;
    IF myn > 0 THEN
        SET _Code = 118031; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myn FROM `tmpSportsRaw` r
        INNER JOIN `Sports` sp ON sp.`SportID` = r.`SportID` AND sp.`Kind` = 'other'
        WHERE CHAR_LENGTH(r.`Name`) < 2 OR CHAR_LENGTH(r.`Name`) > 60;
    IF myn > 0 THEN
        SET _Code = 118032; LEAVE MyProc;
    END IF;
    UPDATE `tmpSportsRaw` r SET r.`Folded` = REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(r.`Name`), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '');
    -- A sport of the list: its own row, no name. Ostalo with a name of the list: that sport (the first in the list's order).
    INSERT IGNORE INTO `tmpSportsPick` (`SportID`, `Name`, `Kind`, `MedicalMonths`, `SortOrder`)
        SELECT IFNULL(m.`SportID`, sp.`SportID`), IF(sp.`Kind` = 'other' AND m.`SportID` IS NULL, LEFT(r.`Name`, 60), ''),
               IFNULL(m.`Kind`, sp.`Kind`), IFNULL(m.`MedicalMonths`, sp.`MedicalMonths`), IFNULL(m.`SortOrder`, sp.`SortOrder`)
        FROM `tmpSportsRaw` r
        INNER JOIN `Sports` sp ON sp.`SportID` = r.`SportID`
        LEFT JOIN `Sports` m ON sp.`Kind` = 'other' AND r.`Folded` <> '' AND m.`Active` = 1 AND m.`Kind` <> 'other'
            AND m.`SportID` = (SELECT x.`SportID` FROM `Sports` x
                               WHERE x.`Active` = 1 AND x.`Kind` <> 'other'
                                 AND (x.`Code` = r.`Folded`
                                      OR REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(x.`NameHr`)), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '') = r.`Folded`
                                      OR REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(x.`NameEn`)), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '') = r.`Folded`
                                      OR FIND_IN_SET(r.`Folded`, x.`Aliases`) > 0)
                               ORDER BY x.`SortOrder`, x.`SportID` LIMIT 1)
        ORDER BY r.`Pos`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSportsRaw`;
END $$

DELIMITER ;
