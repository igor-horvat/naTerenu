USE `naTerenu`;
DROP procedure IF EXISTS `ThemesGet`;
DELIMITER $$
CREATE PROCEDURE `ThemesGet`()
ThemesGet:BEGIN
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

	SELECT `ThemeID`, `ThemeName` FROM Themes;

	SELECT mycode AS exit_code;
END
