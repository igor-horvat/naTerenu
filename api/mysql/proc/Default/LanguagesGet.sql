USE `naTerenu`;
DROP procedure IF EXISTS `LanguagesGet`;
DELIMITER $$
CREATE PROCEDURE `LanguagesGet`()
LanguagesGet:BEGIN
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

	-- Only the languages on offer (Active = 1; Croatian today).
	SELECT `LangID`, `LangISO`, `LangName` FROM Languages WHERE `Active` = 1 ORDER BY `LangID`;

	SELECT mycode AS exit_code;
END
