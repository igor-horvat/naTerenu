USE `naTerenu`;
DROP procedure IF EXISTS `VersionAppGet`;
DELIMITER $$
CREATE PROCEDURE `VersionAppGet`()
LanguagesGet:BEGIN
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

	SELECT `ID`, `Version`, `ExpireDate` FROM VersionAPP;

	SELECT mycode AS exit_code;
END
