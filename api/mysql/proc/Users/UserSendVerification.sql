USE `naTerenu`;
DROP procedure IF EXISTS `UserSendVerification`;
DELIMITER $$
CREATE PROCEDURE `UserSendVerification`(
    IN _Email VARCHAR(100), IN _Token VARCHAR(50), IN _Purpose VARCHAR(20))
MyProc:BEGIN
	-- POST /user/sendverification (public): a new verification token for an inactive account.
	-- Every refusal ROLLBACKs (task 33, as myMails' task 03 fixed the same proc): it used to LEAVE with the transaction
	-- open on its pooled connection, so the next request on that connection ran inside it
	-- (common/database/procTransactions.spec.ts, procTransactions.db.spec.ts).
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
	DECLARE mycode INT DEFAULT 0;

	DECLARE myuserid INT UNSIGNED DEFAULT 0;
    DECLARE myact TINYINT UNSIGNED DEFAULT 0;

    DECLARE rollback INT DEFAULT 0;
	DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;
	START TRANSACTION;

	SELECT `UserID`, `Activity` INTO myuserid, myact
	    FROM Users WHERE `Email` = _Email
        LIMIT 1;

	IF myuserid = 0
    THEN
		SET mycode = 102701, mymessage = "102701=Korisnik sa trazenim e-mailom ne postoji.";
		SELECT mycode AS exit_code;
        ROLLBACK;
        LEAVE MyProc;
	END IF;

    IF myact != 0
    THEN
		SET mycode = 102702, mymessage = "102702=Korisnik sa trazenim e-mailom je vec aktivan.";
		SELECT mycode AS exit_code;
        ROLLBACK;
        LEAVE MyProc;
	END IF;

    UPDATE UserTokens SET `Activity` = 0 WHERE `UserID` = myuserid AND `Purpose` = _Purpose;
    INSERT INTO UserTokens ( UserID, Token, Purpose ) VALUES ( myuserid, _Token, _Purpose );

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
