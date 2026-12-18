USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminThemeSet`;
DELIMITER $$
CREATE PROCEDURE `AdminThemeSet`(
    IN _ActorUserID INT UNSIGNED,
    IN _ID          INT UNSIGNED,
    IN _Name        VARCHAR(50)
)
MyProc:BEGIN
    -- ADMIN ONLY. Renames one Themes row (2026-10-13, busLine's AdminThemeSet). The NAME
    -- only: the ID is read positionally by the apps (0 System, 1 Dark, 2 Light) --
    -- adding or removing one is a release.
    -- Exit codes: 0 ok | 115203 not an admin | 115209 no such row | 115210 empty name.
    -- Answers { ThemeID, NameBefore, ThemeName }.
    DECLARE mycode   INT DEFAULT 0;
    DECLARE myrole   TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mybefore VARCHAR(100) DEFAULT NULL;
    DECLARE myname   VARCHAR(50) DEFAULT '';
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT `ThemeName` INTO mybefore FROM `Themes` WHERE `ThemeID` = _ID LIMIT 1;
    IF mybefore IS NULL THEN
        SET mycode = 115209;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    SET myname = TRIM(COALESCE(_Name, ''));
    IF myname = '' THEN
        SET mycode = 115210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    UPDATE `Themes` SET `ThemeName` = myname WHERE `ThemeID` = _ID;
    SELECT _ID AS `ThemeID`, mybefore AS NameBefore, myname AS `ThemeName`;
    SELECT mycode AS exit_code;
END $$
DELIMITER ;
