USE `naTerenu`;
DROP procedure IF EXISTS `UserVerifyEmailToken`;
DELIMITER $$
CREATE PROCEDURE `UserVerifyEmailToken`(
    IN _Token VARCHAR(50), IN _Purpose VARCHAR(20) )
MyProc:BEGIN
	-- POST /user/verifyemail and GET /user/verifyemail/:uuid (public).
	-- Every refusal ROLLBACKs (task 33, as myMails' task 03 fixed the same proc): it used to LEAVE with the transaction
	-- open on its pooled connection, so the next request on that connection ran inside it and the token row stayed
	-- locked FOR UPDATE (common/database/procTransactions.spec.ts, procTransactions.db.spec.ts).
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
	DECLARE mycode INT DEFAULT 0;

	DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE myuserid INT UNSIGNED DEFAULT 0;
	DECLARE myact TINYINT UNSIGNED DEFAULT 0;
    DECLARE myexpdate DATETIME DEFAULT '1970-01-01 00:00:00';
    DECLARE myattached INT UNSIGNED DEFAULT 0;

    DECLARE rollback INT DEFAULT 0;
	DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;
	START TRANSACTION;

	SELECT tok.`UserTokenID`, tok.`UserID`, usr.`Activity` INTO myid, myuserid, myact
        FROM Users AS usr
	    LEFT JOIN UserTokens AS tok ON tok.`UserID` = usr.`UserID`
        WHERE tok.`Token` = _Token AND tok.`Purpose` = _Purpose AND tok.`Activity` = 1
        LIMIT 1
        FOR UPDATE;

	IF myid < 1
    THEN
		SET mycode = 102501, mymessage = "102501=Token ne postoji.";
		SELECT mycode AS exit_code;
        ROLLBACK;
        LEAVE MyProc;
	END IF;
	IF ( myact != 0 )
	THEN
		SET mycode = 102502, mymessage = "102502=Korisnik je vec aktivan.";
		SELECT mycode AS exit_code;
		ROLLBACK;
		LEAVE MyProc;
	END IF;

    SET myexpdate = DATE_ADD(NOW(), INTERVAL + 3 MONTH);

	UPDATE Users
        SET `ExpireDate` = myexpdate, `Activity` = 1
	    WHERE `UserID` = myuserid;

    -- DELETE FROM UserTokens where `UserID` = myid AND `Purpose` = _Purpose;
    UPDATE UserTokens SET `Activity` = 0 WHERE `UserTokenID` = myid;

    -- The address is proven now: every pending club-role invitation for it attaches (the
    -- roles appear in the account, with their alerts), and every pending guardian invitation
    -- becomes an alert to confirm. Also for somebody who signed up without the invitation
    -- link (PLAN §3.1, §3.2).
    CALL `InvitesAttachForUser`(myuserid, myattached);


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
