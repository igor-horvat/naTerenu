USE `naTerenu`;
DROP procedure IF EXISTS `UserUpdateSettings`;
DELIMITER $$
CREATE PROCEDURE `UserUpdateSettings`(
    IN _UserID INT UNSIGNED,
    IN _Name VARCHAR(100), IN _Surname    VARCHAR(100),
    IN _ThemeID INT UNSIGNED, IN _LangID INT UNSIGNED )
MyProc:BEGIN
    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    DECLARE myuserid INT UNSIGNED DEFAULT 0;

    DECLARE rollback INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;

    SELECT `UserID`  INTO myuserid
        FROM Users WHERE `UserID` = _UserID
        LIMIT 1
        FOR UPDATE;

    IF myuserid = 0
    THEN
        SET mycode = 106801, mymessage = "106801=Korisnik ne postoji.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE Users SET
        `Name` = _Name, `Surname` = _Surname,
        `ThemeID` = _ThemeID, `LangID` = _LangID
        WHERE `UserID` = myuserid;

    IF rollback
    THEN
        SET mycode = 10, mymessage = "10 - Rollback";
        ROLLBACK;
    ELSE
        SET mycode = 0, mymessage = "0 - Commit";
        COMMIT;
    END IF;

    SELECT mycode AS exit_code;
END
