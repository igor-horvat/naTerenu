USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminLanguageSet`;
DELIMITER $$
CREATE PROCEDURE `AdminLanguageSet`(
    IN _ActorUserID INT UNSIGNED,
    IN _ID          INT UNSIGNED,
    IN _Name        VARCHAR(50)
)
MyProc:BEGIN
    -- ADMIN ONLY. Renames one Languages row (2026-10-13, busLine's AdminLanguageSet). The NAME
    -- only: the ID is read positionally by the apps, and a language is also a locale
    -- file bundled into each app -- adding one, or changing its ISO, is a release.
    -- Exit codes: 0 ok | 115203 not an admin | 115209 no such row | 115210 empty name.
    -- Answers { LangID, NameBefore, LangName }.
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
    SELECT `LangName` INTO mybefore FROM `Languages` WHERE `LangID` = _ID LIMIT 1;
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
    UPDATE `Languages` SET `LangName` = myname WHERE `LangID` = _ID;
    SELECT _ID AS `LangID`, mybefore AS NameBefore, myname AS `LangName`;
    SELECT mycode AS exit_code;
END $$
DELIMITER ;
