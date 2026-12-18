USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InviteSignUp`;
DELIMITER $$
CREATE PROCEDURE `InviteSignUp`(
    IN _TokenHash      CHAR(64),
    IN _Password       VARCHAR(100),
    IN _Salt           VARCHAR(25),
    IN _Name           VARCHAR(50),
    IN _Surname        VARCHAR(50),
    IN _Phone          VARCHAR(20),      -- E.164 or '' (optional, never matched)
    IN _PrivacyVersion VARCHAR(20),
    IN _TermsVersion   VARCHAR(20),
    IN _AppName        VARCHAR(20),
    IN _Locale         VARCHAR(5),
    IN _LangID         TINYINT UNSIGNED, -- from the locale; not active -> 5
    IN _Relation       VARCHAR(20)       -- a claim (Kind member): mother | father | legal_guardian ('' = the club's record)
)
MyProc:BEGIN
    -- Accept an invitation with NO session (the site's /invite/<token>, task 04): name,
    -- password and the two consents. The token was mailed to that address, so it PROVES the
    -- address: the account is created VERIFIED (Activity 1) and
    --   * a CLUB-ROLE invitation -- with any other pending one for that address -- attaches at
    --     once (InvitesAttachForUser);
    --   * a GUARDIAN invitation makes its links (GuardianInviteAttach); the account gets its
    --     own person (PersonEnsureMember);
    --   * THE CLUB'S INVITATION TO CLAIM A MEMBER (MemberInvites; task 10) makes the claim
    --     (MemberInviteAttach -> MemberClaimApply): the new account is the child's guardian, or --
    --     Relation 'self' -- the member (from 16 only);
    --   * an OWN-ACCOUNT invitation attaches the account to the EXISTING person -- ONLY FROM 16
    --     (117307; GuardianInviteAttach checks the birth date again) -- so no second person is
    --     made for the child.
    -- Once.
    -- Codes: 117101 unknown, used, revoked or expired | 117102 that address has an account
    --        (sign in and accept) | 117003 / 117004 the club is closed / paused | 117307 under
    --        16 | 115662 no consent versions | 117303 / 117314 | 117010 rolled back.
    -- Sets: result { UserID, Email, Kind, ClubID, Attached }.
    DECLARE myinvite INT UNSIGNED DEFAULT 0;
    DECLARE myginvite INT UNSIGNED DEFAULT 0;
    DECLARE myminvite, mymember, myperson INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(12) DEFAULT 'club_role';
    DECLARE myemail VARCHAR(100) DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylang TINYINT UNSIGNED DEFAULT 5;
    DECLARE mynewuser INT UNSIGNED DEFAULT 0;
    DECLARE myattached INT UNSIGNED DEFAULT 0;
    DECLARE mygattached INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('InviteSignUp: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF IFNULL(_PrivacyVersion, '') = '' OR IFNULL(_TermsVersion, '') = '' THEN
        SELECT 115662 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT i.`InviteID`, i.`Email`, i.`ClubID` INTO myinvite, myemail, myclub FROM `Invites` i
        WHERE i.`TokenHash` = _TokenHash AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW() LIMIT 1;
    IF IFNULL(myinvite, 0) = 0 THEN
        SELECT gi.`InviteID`, gi.`Email`, gi.`Kind` INTO myginvite, myemail, mykind FROM `GuardianInvites` gi
            WHERE gi.`TokenHash` = _TokenHash AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW() LIMIT 1;
        IF IFNULL(myginvite, 0) = 0 THEN
            SELECT mi.`InviteID`, mi.`Email`, mi.`ClubID` INTO myminvite, myemail, myclub FROM `MemberInvites` mi
                WHERE mi.`TokenHash` = _TokenHash AND mi.`Status` = 'pending' AND mi.`ExpiresAt` > NOW() LIMIT 1;
            IF IFNULL(myminvite, 0) = 0 THEN
                SELECT 117101 AS exit_code; LEAVE MyProc;
            END IF;
            SET mykind = 'member';
        END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM `Users` WHERE `Email` = myemail) THEN
        SELECT 117102 AS exit_code; LEAVE MyProc;
    END IF;
    IF myinvite > 0 THEN
        CALL `ClubWriteCheck`(myclub, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT IFNULL((SELECT `LangID` FROM `Languages` WHERE `LangID` = _LangID AND `Active` = 1 LIMIT 1), 5) INTO mylang;
    START TRANSACTION;
    -- As UserSignUp, but active: no verification token -- the invitation was it.
    INSERT INTO `Users` (
        `Email`, `Phone`, `Password`, `Salt`, `PassUuid`, `Name`, `Surname`, `Activity`, `Role`, `ExpireDate`,
        `ThemeID`, `LangID`, `ManagedBy_UserID`, `Perm`, `FirstDate`
    ) VALUES (
        myemail, NULLIF(TRIM(IFNULL(_Phone, '')), ''), _Password, _Salt, UUID(), TRIM(_Name), TRIM(IFNULL(_Surname, '')), 1, 2,
        NOW() + INTERVAL 3 MONTH, 0, mylang, NULL, '11-111111111', NOW()
    );
    SET mynewuser = LAST_INSERT_ID();
    INSERT IGNORE INTO `UserSettings` (`UserID`, `LangID`) VALUES (mynewuser, mylang);
    INSERT IGNORE INTO `UserConsents` (`UserID`, `DocType`, `DocVersion`, `Source`, `AppName`, `Locale`) VALUES
        (mynewuser, 'privacy', _PrivacyVersion, 'invite', LEFT(IFNULL(_AppName, ''), 20), LEFT(IFNULL(_Locale, ''), 5)),
        (mynewuser, 'terms',   _TermsVersion,   'invite', LEFT(IFNULL(_AppName, ''), 20), LEFT(IFNULL(_Locale, ''), 5));
    IF myginvite > 0 THEN
        -- own_account: the person exists already, so none is made; guardian: the adult's own.
        IF mykind = 'guardian' THEN
            CALL `PersonEnsureMember`(mynewuser);
        END IF;
        CALL `GuardianInviteAttach`(myginvite, mynewuser, mygattached, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    ELSEIF myminvite > 0 THEN
        -- The claim decides what the account's person is (its own; or, for 'self' on a record the
        -- guardians already claimed, the existing person).
        CALL `MemberInviteAttach`(myminvite, mynewuser, _Relation, 0, mymember, myperson, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        SET mygattached = 1;
    ELSE
        CALL `PersonEnsureMember`(mynewuser);
    END IF;
    CALL `InvitesAttachForUser`(mynewuser, myattached);
    COMMIT;
    SELECT 'result' AS _set, mynewuser AS `UserID`, myemail AS `Email`, mykind AS `Kind`,
        IF(myclub > 0, myclub, NULL) AS `ClubID`, myattached + mygattached AS `Attached`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
