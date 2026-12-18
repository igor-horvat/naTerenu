USE `naTerenu`;
DROP procedure IF EXISTS `UserGet`;
DELIMITER $$
CREATE PROCEDURE `UserGet`( IN _UserID INT UNSIGNED )
MyProc:BEGIN
    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    DECLARE myuserid INT UNSIGNED DEFAULT 0;
    DECLARE myact TINYINT UNSIGNED DEFAULT 0;

    SELECT `UserID`, `Activity` INTO myuserid, myact
        FROM Users WHERE `UserID` = _UserID
        LIMIT 1;

    IF myuserid < 1
    THEN
        SET mycode = 100301, mymessage = "100301=Korisnik ne postoji.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Phone i ProfilePicture: PUT /user/profile/me ih prima, pa ih GET mora i vratiti.
    -- Salt i PassUuid su namjerno izbaceni — nijedan pozivatelj ih ne koristi, a
    -- ovaj red je isao ravno klijentu preko /user/profile/me.
    SELECT `UserID`, `Email`, `Phone`, `Name`, `Surname`, `ProfilePicture`, `FirstDate`, `LastDate`, `Activity`, `Role`, `ThemeID`, Users.`LangID`, `LangISO`, `Perm`
        FROM Users
        INNER JOIN Languages ON Users.langID = Languages.langID
        WHERE UserID = myuserid
        LIMIT 1;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
