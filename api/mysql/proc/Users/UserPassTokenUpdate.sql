USE `naTerenu`;
DROP procedure IF EXISTS `UserPassTokenUpdate`;
DELIMITER $$
CREATE PROCEDURE `UserPassTokenUpdate`(
	IN _UserID INT UNSIGNED, IN _Password VARCHAR(100), IN _Salt VARCHAR(25), IN _Purpose VARCHAR(20) )
MyProc:BEGIN
	-- POST /user/newpassword: the password set from the link in a reset mail. A new
	-- PassUuid, so every refresh token of the account is refused from now on (4002),
	-- and the token is spent.
	--
	-- Transaction handling ported from busLine 2026-10-12: refusals ROLLBACK instead of
	-- leaving the row locked; NULL means "not found" (UserID 0 is a real account); EXIT
	-- HANDLER, atomic under a deadlock. Since DB 21 it SIGNS OUT EVERY SESSION of the
	-- account (a reset is what you do when somebody else may have the password; the
	-- reset page is not signed in, so there is none to keep).
	-- Since 2026-10-28 (busLine's D11, 2026-10-23) it also CLEARS THE FAILED-LOGIN
	-- COUNTER (RetryNr = 0). Over 10, UserGetByEmail / UserGetByPhone refuse every
	-- login with 100203, and until now only staff could lift that (console > Clear
	-- failed logins): the person had no way out, and anybody who knew the address
	-- could lock the account for good with eleven wrong passwords. A new password set
	-- from the link proves the mailbox, which is what the counter guards; the 100203
	-- text in the app points at "Forgot password?" for this reason. The signed-in
	-- password change (UserUpdatePassword) does not clear it.
	-- Returns data[0] = { SessionsRevoked }, data[1] = exit_code
	-- (0 ok | 100401 no such user | 100402 inactive | 10 rolled back).
	DECLARE mycode INT DEFAULT 0;
	DECLARE myuserid INT UNSIGNED DEFAULT NULL;
	DECLARE myact TINYINT UNSIGNED DEFAULT 0;
	DECLARE myrevoked INT UNSIGNED DEFAULT 0;
	DECLARE EXIT HANDLER FOR SQLEXCEPTION
	BEGIN
		ROLLBACK;
		SELECT 10 AS exit_code;
	END;

	START TRANSACTION;
	SELECT `UserID`, `Activity` INTO myuserid, myact
		FROM Users WHERE `UserID` = _UserID
		LIMIT 1
		FOR UPDATE;
	IF myuserid IS NULL THEN
		ROLLBACK;
		SET mycode = 100401;
		SELECT mycode AS exit_code;
		LEAVE MyProc;
	END IF;
	IF myact <> 1 THEN
		ROLLBACK;
		SET mycode = 100402;
		SELECT mycode AS exit_code;
		LEAVE MyProc;
	END IF;

	UPDATE Users SET `Password` = _Password, `Salt` = _Salt, `PassUuid` = uuid(),
	                 `ExpireDate` = DATE_ADD(NOW(), INTERVAL 3 MONTH), `RetryNr` = 0
		WHERE `UserID` = myuserid;
	UPDATE UserTokens SET `Activity` = 0 WHERE `UserID` = myuserid AND `Purpose` = _Purpose;
	UPDATE `UserSessions`
		SET `RevokedAt` = NOW(), `RevokedByUserID` = myuserid
		WHERE `UserID` = myuserid AND `RevokedAt` IS NULL AND `ExpiresAt` > NOW();
	SET myrevoked = ROW_COUNT();
	COMMIT;

	SELECT myrevoked AS `SessionsRevoked`;
	SELECT mycode AS exit_code;
END $$
DELIMITER ;
