USE `naTerenu`;
DROP procedure IF EXISTS `UserSignUp`;
DELIMITER $$
CREATE PROCEDURE `UserSignUp`(
    IN _Email VARCHAR(100), IN _Password VARCHAR(100), IN _Salt VARCHAR(25), IN _Token VARCHAR(50), IN _Purpose VARCHAR(20),
    IN _Name VARCHAR(50), IN _Surname VARCHAR(50),
    -- E.164 (+385...), normalised and checked by the API (common/validation/phone.ts).
    -- Not verified and not unique: never a login (see 3_Users.sql).
    IN _Phone VARCHAR(20),
    -- Consent, stamped by the API: the published versions the form linked to.
    IN _PrivacyVersion VARCHAR(20), IN _TermsVersion VARCHAR(20), IN _AppName VARCHAR(20), IN _Locale VARCHAR(5),
    -- The account's language, from the form's locale (the API: hr 5, en 1). Any
    -- value that is not an active language (Languages.Active) becomes 5, Croatian.
    IN _LangID TINYINT UNSIGNED)
MyProc:BEGIN
	DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
	DECLARE mycode INT DEFAULT 0;

	DECLARE myuserid INT UNSIGNED DEFAULT 0;
	DECLARE myexpdate DATETIME DEFAULT NOW();
	DECLARE mylang TINYINT UNSIGNED DEFAULT 5;
    DECLARE lastid INT;

    DECLARE rollback INT DEFAULT 0;
	DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;
	SELECT IFNULL((SELECT `LangID` FROM Languages WHERE `LangID` = _LangID AND `Active` = 1 LIMIT 1), 5) INTO mylang;

	START TRANSACTION;

	SELECT `UserID` INTO myuserid
	    FROM Users WHERE `Email` = _Email
        LIMIT 1;

	IF myuserid > 0
    THEN
		ROLLBACK;
		SET mycode = 102601, mymessage = "102601=Korisnik sa tim e-mailom vec postoji.";
		SELECT mycode AS exit_code;
        LEAVE MyProc;
	END IF;

    -- Two things this schema forces:
    --   * no `ShareCode` column — that was route sharing
    --   * `ManagedBy_UserID` NULL, not 1: it is a self-FK to Users, and in a fresh
    --     database there is no user 1 to point at, so the literal fails the
    --     constraint on the very first signup.
    INSERT INTO Users (
        `Email`, `Phone`, `Password`, `Salt`, `PassUuid`, `Name`, `Surname`, `Activity`, `Role`, `ExpireDate`,
        `ThemeID`, `LangID`, `ManagedBy_UserID`, `Perm`, `FirstDate`
    ) VALUES (
        _Email, NULLIF(_Phone, ''), _Password, _Salt, uuid(), _Name, IFNULL(_Surname, ''), 0, 2, myexpdate,
        -- LangID: the form's language if it is active, else 5 = Croatian (the default).
        0, mylang, NULL, '11-111111111', NOW()
    );

    SET lastid = LAST_INSERT_ID();

    INSERT INTO UserTokens ( UserID, Token, Purpose ) VALUES ( lastid, _Token, _Purpose );

    -- The settings row up front. Each getter also creates its own row on demand
    -- (INSERT IGNORE), so this is belt and braces -- but it means a brand-new user reads
    -- back a complete account on the first call rather than one assembled getter by getter.
    INSERT IGNORE INTO UserSettings     ( UserID, LangID )
        SELECT lastid, `LangID` FROM Users WHERE `UserID` = lastid;

    -- EVERY ACCOUNT HAS ITS OWN PERSON (120_Persons.sql). Signing up creates the user's own
    -- person, and nothing else: children are added in "Moja djeca".
    CALL `PersonEnsureMember`(lastid);


    -- Consent: the two acceptances, in the same transaction as the account so
    -- one can never exist without the other. The versions come from the API's
    -- LEGAL_VERSIONS, never from the client.
    IF IFNULL(_PrivacyVersion, '') = '' OR IFNULL(_TermsVersion, '') = '' THEN
        ROLLBACK;
        SET mycode = 115662;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO UserConsents ( `UserID`, `DocType`, `DocVersion`, `Source`, `AppName`, `Locale` ) VALUES
        ( lastid, 'privacy', _PrivacyVersion, 'signup', LEFT(IFNULL(_AppName, ''), 20), LEFT(IFNULL(_Locale, ''), 5) ),
        ( lastid, 'terms',   _TermsVersion,   'signup', LEFT(IFNULL(_AppName, ''), 20), LEFT(IFNULL(_Locale, ''), 5) );

    -- Invitations are NOT attached here: this address is not verified yet. They attach
    -- in UserVerifyEmailToken (InvitesAttachForUser), once it is.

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
