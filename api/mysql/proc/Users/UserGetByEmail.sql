USE `naTerenu`;
DROP procedure IF EXISTS `UserGetByEmail`;
DELIMITER $$
CREATE PROCEDURE `UserGetByEmail`(
    IN _Email VARCHAR(100), IN _Password VARCHAR(100) )
MyProc:BEGIN
    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    DECLARE myuserid INT UNSIGNED DEFAULT 0;
    DECLARE mydate DATETIME DEFAULT NOW();
    DECLARE myact TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybrpok TINYINT UNSIGNED DEFAULT 10;
    DECLARE myexpiredate DATETIME DEFAULT '1970-01-01 00:00:00';
    DECLARE myok INT DEFAULT 0;
    DECLARE mypasswd VARCHAR(100) DEFAULT '';
    DECLARE rollback INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;
    START TRANSACTION;

    SELECT `UserID`, `Password`, `RetryNr`, `Activity`, `ExpireDate`
        INTO myuserid, mypasswd, mybrpok, myact, myexpiredate
        FROM Users WHERE `Email` = _Email
        LIMIT 1
        FOR UPDATE;

    IF myuserid < 1
    THEN
        SET mycode = 100201, mymessage = "100201=Korisnik ne postoji.";
        SELECT mycode AS exit_code;
        ROLLBACK;
        LEAVE MyProc;
    END IF;
    IF myact != 1
    THEN
        SET mycode = 100202, mymessage = "100202=Korisnik je neaktivan.";
        SELECT mycode AS exit_code;
        ROLLBACK;
        LEAVE MyProc;
    END IF;
    IF mybrpok > 10
    THEN
        SET mycode = 100203, mymessage = "100203=Previše neuspješnih pokušaja prijave.";
        SELECT mycode AS exit_code;
        ROLLBACK;
        LEAVE MyProc;
    END IF;

    SET myok = STRCMP( mypasswd, _Password);
    IF myok != 0
    THEN
        SET mybrpok = mybrpok + 1;
        UPDATE Users SET `RetryNr` = mybrpok WHERE `Email` = _Email;
        IF rollback
        THEN
            SET mycode = 100207, mymessage = "100207=Rollback set.";
            ROLLBACK;
        ELSE
            SET mycode = 100208, mymessage = "100208=Kriva lozinka.";
            COMMIT;
        END IF;
    ELSE
        SET mybrpok = 0;
        UPDATE Users SET `RetryNr` = mybrpok WHERE `Email` = _Email;
        IF rollback
        THEN
            SET mycode = 100206, mymessage = "100206=Rollback reset.";
            ROLLBACK;
        ELSE
            SELECT `UserID`, `Email`, `Name`, `Surname`, `Salt`, `PassUuid`, `FirstDate`, `LastDate`, `Activity`, `Role`, `ThemeID`, Users.`LangID`, `LangISO`, `Perm`
                FROM Users
                INNER JOIN Languages ON Users.langID = Languages.langID
                WHERE Email = _Email
                LIMIT 1;
            COMMIT;
        END IF;
    END IF;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
