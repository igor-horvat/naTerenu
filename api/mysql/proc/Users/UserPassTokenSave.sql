USE `naTerenu`;
DROP procedure IF EXISTS `UserPassTokenSave`;
DELIMITER $$
CREATE PROCEDURE `UserPassTokenSave`(
	IN _Email VARCHAR(100), IN _Token VARCHAR(50), IN _Purpose VARCHAR(20) )
MyProc:BEGIN
	-- POST /user/forgotpassword: a new single-use reset token for an address.
	--
	-- Rewritten 2026-10-12 (transaction handling ported from busLine):
	--   * an unknown or inactive address is NOT an error any more. The route answers
	--     `true` either way, so the reset form cannot be used to find out who has an
	--     account. `Send` = 0 tells the API to send nothing;
	--   * one mail per address per 60 s (`Send` = 0 again, the token is not replaced),
	--     so the public form cannot fill somebody's inbox;
	--   * every refusal ROLLBACKs -- they used to LEAVE with the transaction open and
	--     the Users row locked FOR UPDATE on a pooled connection;
	--   * EXIT HANDLER instead of a CONTINUE flag: under a deadlock InnoDB rolls the
	--     transaction back itself and the statements after it ran in autocommit.
	-- Returns data[0] = { Send }, data[1] = exit_code (0 | 10 rolled back).
	DECLARE myuserid INT UNSIGNED DEFAULT NULL;
	DECLARE myact TINYINT UNSIGNED DEFAULT 0;
	DECLARE EXIT HANDLER FOR SQLEXCEPTION
	BEGIN
		ROLLBACK;
		SELECT 10 AS exit_code;
	END;

	START TRANSACTION;
	SELECT `UserID`, `Activity` INTO myuserid, myact
		FROM Users WHERE `Email` = _Email AND `DeletedAt` IS NULL
		LIMIT 1
		FOR UPDATE;
	IF myuserid IS NULL OR myact <> 1 THEN
		ROLLBACK;
		SELECT 0 AS `Send`;
		SELECT 0 AS exit_code;
		LEAVE MyProc;
	END IF;
	IF EXISTS (SELECT 1 FROM UserTokens
	           WHERE `UserID` = myuserid AND `Purpose` = _Purpose AND `Activity` = 1
	             AND `DateLC` > NOW() - INTERVAL 60 SECOND) THEN
		ROLLBACK;
		SELECT 0 AS `Send`;
		SELECT 0 AS exit_code;
		LEAVE MyProc;
	END IF;

	-- Any earlier link stops working: only the newest mail's link resets.
	UPDATE UserTokens SET `Activity` = 0 WHERE `UserID` = myuserid AND `Purpose` = _Purpose;
	INSERT INTO UserTokens ( `UserID`, `Token`, `Purpose` ) VALUES ( myuserid, _Token, _Purpose );
	COMMIT;

	SELECT 1 AS `Send`;
	SELECT 0 AS exit_code;
END $$
DELIMITER ;
