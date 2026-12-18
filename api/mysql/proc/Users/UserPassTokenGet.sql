USE `naTerenu`;
DROP procedure IF EXISTS `UserPassTokenGet`;
DELIMITER $$
CREATE PROCEDURE `UserPassTokenGet`(
     IN _Token VARCHAR(50), IN _Purpose VARCHAR(20) )
MyProc:BEGIN
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
	DECLARE mycode INT DEFAULT 0;

	DECLARE myid INT UNSIGNED DEFAULT 0;
	DECLARE myact TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydate DATETIME DEFAULT "1970-01-01 00:00:00";
    DECLARE mypass VARCHAR(100) DEFAULT "";
    DECLARE mysalt VARCHAR(25) DEFAULT "";

	SELECT tok.`UserID`, usr.`Activity`, tok.`DateLC`, usr.`Password`, usr.`Salt`
	    INTO myid, myact, mydate, mypass, mysalt
	    FROM UserTokens AS tok
        LEFT JOIN Users AS usr ON tok.`UserID` = usr.`UserID`
        WHERE tok.`Token` = _Token AND tok.`Purpose` = _Purpose AND tok.`Activity` = 1;

	IF myid < 1
    THEN
		SET mycode = 100801, mymessage = "100801=Token ne postoji.";
		SELECT mycode AS exit_code;
        LEAVE MyProc;
	END IF;
	IF myact != 1
    THEN
		SET mycode = 100802, mymessage = "100802=Korisnik je neaktivan.";
		SELECT mycode AS exit_code;
        LEAVE MyProc;
	END IF;

    SELECT myid AS UserID, mydate AS DateLC, mypass AS `Password`, mysalt AS Salt;

	SELECT mycode AS exit_code;
END
