USE `naTerenu`;
DROP procedure IF EXISTS `UserGetOnlyByEmail`;
DELIMITER $$
CREATE PROCEDURE `UserGetOnlyByEmail`( IN _Email VARCHAR(100) )
MyProc:BEGIN
    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    DECLARE myuserid INT UNSIGNED DEFAULT 0;
	DECLARE mydate DATETIME DEFAULT NOW();
	DECLARE myact TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybrpok TINYINT UNSIGNED DEFAULT 10;
	DECLARE myexpiredate DATETIME DEFAULT '1970-01-01 00:00:00';

	SELECT `UserID`, `Activity`, `RetryNr`, `ExpireDate`
         INTO myuserid, myact, mybrpok, myexpiredate
	    FROM Users WHERE `Email` = _Email
        LIMIT 1;

	IF myuserid < 1
    THEN
		SET mycode = 100105, mymessage = "100105=Korisnik ne postoji.";
		SELECT mycode AS exit_code;
        LEAVE MyProc;
	END IF;
	IF myact != 1
    THEN
		SET mycode = 100102, mymessage = "100102=Korisnik je neaktivan.";
		SELECT mycode AS exit_code;
        LEAVE MyProc;
	END IF;
	IF mybrpok > 10
    THEN
		SET mycode = 100103, mymessage = "100103=Previše neuspješnih pokušaja prijave.";
		SELECT mycode AS exit_code;
        LEAVE MyProc;
	END IF;
#	IF ( myexpiredate < mydate )
#	THEN
#		SET mycode = 100104, mymessage = "100104=Vrijeme korištenja lozinke je isteklo.";
#		SELECT mycode AS exit_code;
#		LEAVE MyProc;
#	END IF;
#	SET mydate = DATE_ADD(NOW(), INTERVAL +7 DAY);
#	IF ( myexpiredate < mydate )
#	THEN
#		SET mycode = 1, mymessage = "1=Lozinka je pred istekom.";
#	END IF;

    SELECT Users.`UserID`, `Email`, `Name`, `Surname`, `Salt`, `FirstDate`, `LastDate`, `Activity`, `Role`, `ThemeID`, Users.`LangID`, `LangISO`
	    FROM Users
        INNER JOIN Languages ON Users.langID = Languages.langID
        WHERE Users.`UserID` = myuserid
        LIMIT 1;

	SELECT mycode AS exit_code;
END
