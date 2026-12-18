USE `naTerenu`;
DROP procedure IF EXISTS `UserUpdateProfile`;
DELIMITER $$
CREATE PROCEDURE `UserUpdateProfile`(
    IN _UserID         INT UNSIGNED,
    IN _Name           VARCHAR(100),
    IN _Surname        VARCHAR(100),
    IN _Email          VARCHAR(255),
    IN _Phone          VARCHAR(20),
    -- ProfilePicture semantics:
    --   NULL  → leave existing value unchanged
    --   ''    → clear the avatar (column becomes NULL)
    --   else  → set to the supplied value (base64 data URI)
    IN _ProfilePicture LONGTEXT )
MyProc:BEGIN
    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;
    DECLARE myuserid INT UNSIGNED DEFAULT 0;
    DECLARE rollback INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;

    SELECT `UserID` INTO myuserid
        FROM Users WHERE `UserID` = _UserID
        LIMIT 1
        FOR UPDATE;

    IF myuserid = 0 THEN
        SET mycode = 107001, mymessage = "107001=Korisnik ne postoji.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The e-mail is NOT changed here. It is what an invitation attaches to and what
    -- "an account with that e-mail exists, add it at once" matches (Invites), so it must
    -- stay the address that was verified; a change of address needs its own verified
    -- flow (later work). The same address again is fine (the app sends the whole form).
    IF _Email IS NOT NULL AND _Email != ''
       AND NOT EXISTS (SELECT 1 FROM Users WHERE `UserID` = _UserID AND `Email` = _Email) THEN
        SET mycode = 107003, mymessage = "107003=E-mail se ne mijenja u profilu.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The phone is NOT checked for uniqueness: it is not verified, so a duplicate says
    -- nothing about who owns the number (3_Users.sql). E.164 from the API.

    UPDATE Users SET
        `Name`           = _Name,
        `Surname`        = _Surname,
        `Phone`          = IF(_Phone IS NOT NULL AND _Phone != '', _Phone, `Phone`),
        `ProfilePicture` = CASE
                              WHEN _ProfilePicture IS NULL THEN `ProfilePicture`
                              WHEN _ProfilePicture = ''   THEN NULL
                              ELSE _ProfilePicture
                           END
        WHERE `UserID` = myuserid;

    -- The account's own person carries the same name (120_Persons.sql).
    CALL `PersonAccountSync`(myuserid);

    IF rollback THEN
        SET mycode = 10, mymessage = "10 - Rollback";
        ROLLBACK;
    ELSE
        SET mycode = 0, mymessage = "0 - Commit";
        COMMIT;
    END IF;

    SELECT mycode AS exit_code;
END
