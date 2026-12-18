USE `naTerenu`;
DROP procedure IF EXISTS `UserRequestSave`;
DELIMITER $$
CREATE PROCEDURE `UserRequestSave`(
	IN _Email VARCHAR(100))
MyProc:BEGIN
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
	DECLARE mycode INT DEFAULT 0;

	DECLARE myuserid INT UNSIGNED DEFAULT 0;
	DECLARE myact TINYINT UNSIGNED DEFAULT 0;

    DECLARE rollback INT DEFAULT 0;
	DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;

	SELECT `UserID`, `Activity`
        INTO myuserid, myact
	    FROM Users WHERE `Email` = _Email
        LIMIT 1;

	IF ( myuserid != 0 )
	THEN
		SET mycode = 100901, mymessage = "100901=Korisnik ne postoji.";
		SELECT mycode AS exit_code;
		LEAVE MyProc;
	END IF;

    INSERT INTO UserRequests ( `Email` ) VALUES ( _Email );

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
