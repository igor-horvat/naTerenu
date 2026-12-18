USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminRefData`;
DELIMITER $$
CREATE PROCEDURE `AdminRefData`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. The small lookup tables, each with how many accounts depend on a row
    -- (2026-10-13; busLine's AdminRefData without trophies). The question before editing
    -- a lookup value is never "what does it say" -- it is "how many am I about to affect".
    --
    -- Sets: languages (with Active), themes. Exit 115203 not an admin.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT 'languages' AS _set, l.`LangID`, l.`LangISO`, l.`LangName`, l.`Active`, l.`DateLC`,
           (SELECT COUNT(*) FROM Users u WHERE u.`LangID` = l.`LangID` AND u.`DeletedAt` IS NULL) AS Users
    FROM Languages l ORDER BY l.`LangID`;

    SELECT 'themes' AS _set, t.`ThemeID`, t.`ThemeName`, t.`DateLC`,
           (SELECT COUNT(*) FROM Users u WHERE u.`ThemeID` = t.`ThemeID` AND u.`DeletedAt` IS NULL) AS Users
    FROM Themes t ORDER BY t.`ThemeID`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
