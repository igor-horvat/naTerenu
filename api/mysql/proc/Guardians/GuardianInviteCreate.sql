USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianInviteCreate`;
DELIMITER $$
CREATE PROCEDURE `GuardianInviteCreate`(
    IN _UserID      INT UNSIGNED,
    IN _Kind        VARCHAR(12),       -- guardian | own_account
    IN _Email       VARCHAR(100),      -- lower-cased and checked by the API
    IN _Name        VARCHAR(100),      -- as the inviter typed it ('' = none)
    IN _Relation    VARCHAR(20),       -- guardian: mother | father | legal_guardian | grandmother | grandfather | other
    IN _Level       VARCHAR(10),       -- guardian: full | helper; '' = the relation's default
    IN _ChildIDs    VARCHAR(255),      -- '12' or '12,15': the inviter's children it names
    IN _TokenHash   CHAR(64),          -- SHA-256 of the token the API made
    IN _ExpiresDays INT UNSIGNED
)
MyProc:BEGIN
    -- A GUARDIAN invites an e-mail (PLAN §3.2 steps 4-5; 122_GuardianInvites.sql):
    --   guardian     another adult for one or several of the caller's children, with the
    --                relation and the level (mother / father / legal_guardian default to full,
    --                the others to helper);
    --   own_account  the child's own e-mail, for exactly one child, ONLY FROM 16 (117307).
    -- ONLY A GUARDIAN (level full) of EVERY named child may invite: a helper cannot (117302),
    -- and a child that is not the caller's is "not found" (117301).
    -- A new invitation from the same sender to the same address revokes the pending one.
    -- An invitation is ALWAYS made (nothing attaches unasked): an account with that verified
    -- e-mail gets the alert guardian_invite and confirms (GuardianInviteDecide); anybody else
    -- gets the mail with <web>/invite/<token>.
    -- Codes: 117104 no e-mail | 117311 unknown kind, relation or level | 117309 no children, or
    --        too many, or not one for own_account | 117301 | 117302 | 117308 your own address |
    --        117307 under 16 (or no birth date) | 117314 the child has an account already |
    --        117303 a named child already has 6 adults | 117306 that account is already tied to
    --        every named child | 117310 rolled back.
    -- Sets: result { InviteID, Kind, Email, Name, Relation, Level, HasAccount, UserID, LangID,
    --        ExpiresAt, InviterName, Children (names, ', ') }, alerts (0..1).
    DECLARE myemail VARCHAR(100) DEFAULT NULL;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myrelation VARCHAR(20) DEFAULT 'other';
    DECLARE mymyemail VARCHAR(100) DEFAULT '';
    DECLARE mycount INT DEFAULT 0;
    DECLARE myok INT DEFAULT 0;
    DECLARE myhelper INT DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT 0;
    DECLARE myinvite INT UNSIGNED DEFAULT 0;
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE mynames VARCHAR(255) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('GuardianInviteCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117310 AS exit_code;
    END;
    SET myemail = NULLIF(LOWER(TRIM(IFNULL(_Email, ''))), '');
    IF myemail IS NULL THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('guardian', 'own_account') THEN
        SELECT 117311 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Kind = 'guardian' THEN
        IF IFNULL(_Relation, '') NOT IN ('mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other')
           OR IFNULL(_Level, '') NOT IN ('', 'full', 'helper') THEN
            SELECT 117311 AS exit_code; LEAVE MyProc;
        END IF;
        SET myrelation = _Relation;
        SET mylevel = IF(IFNULL(_Level, '') <> '', _Level,
                         IF(_Relation IN ('mother', 'father', 'legal_guardian'), 'full', 'helper'));
    ELSE
        SET myrelation = 'other', mylevel = 'full';
    END IF;
    IF IFNULL(_ChildIDs, '') NOT REGEXP '^[0-9]+(,[0-9]+){0,19}$' THEN
        SELECT 117309 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpInviteChildren`;
    CREATE TEMPORARY TABLE `tmpInviteChildren` (`PersonID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpInviteChildren` (`PersonID`)
        SELECT j.`id` FROM JSON_TABLE(CONCAT('[', _ChildIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    SELECT COUNT(*) INTO mycount FROM `tmpInviteChildren`;
    IF mycount = 0 OR (_Kind = 'own_account' AND mycount <> 1) THEN
        SELECT 117309 AS exit_code; LEAVE MyProc;
    END IF;
    -- Every named child: the caller's, as a GUARDIAN.
    SELECT IFNULL(SUM(g.`Level` = 'full'), 0), IFNULL(SUM(g.`Level` = 'helper'), 0) INTO myok, myhelper
        FROM `tmpInviteChildren` t
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = t.`PersonID` AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL;
    IF myok + myhelper < mycount THEN
        SELECT 117301 AS exit_code; LEAVE MyProc;
    END IF;
    IF myhelper > 0 THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LOWER(u.`Email`) INTO mymyemail FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    IF mymyemail = myemail THEN
        SELECT 117308 AS exit_code; LEAVE MyProc;
    END IF;
    -- Only a VERIFIED account is matched (an unverified one could be anybody's typo).
    SELECT `UserID` INTO mytarget FROM `Users`
        WHERE `Email` = myemail AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    SET mytarget = IFNULL(mytarget, 0);
    IF _Kind = 'own_account' THEN
        IF EXISTS (SELECT 1 FROM `tmpInviteChildren` t INNER JOIN `Persons` p ON p.`PersonID` = t.`PersonID`
                   WHERE p.`UserID` IS NOT NULL) THEN
            SELECT 117314 AS exit_code; LEAVE MyProc;
        END IF;
        -- ONLY FROM 16 (Zakon o provedbi GDPR čl. 19; PLAN §3.2 step 5). No birth date = not proven.
        IF EXISTS (SELECT 1 FROM `tmpInviteChildren` t INNER JOIN `Persons` p ON p.`PersonID` = t.`PersonID`
                   WHERE p.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, p.`BirthDate`, CURDATE()) < 16) THEN
            SELECT 117307 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        IF EXISTS (SELECT 1 FROM `tmpInviteChildren` t
                   WHERE (SELECT COUNT(*) FROM `Guardians` g WHERE g.`ChildPersonID` = t.`PersonID` AND g.`EndedAt` IS NULL) >= 6) THEN
            SELECT 117303 AS exit_code; LEAVE MyProc;
        END IF;
        IF mytarget > 0 AND NOT EXISTS (SELECT 1 FROM `tmpInviteChildren` t
                   WHERE NOT EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = t.`PersonID`
                                     AND g.`AdultUserID` = mytarget AND g.`EndedAt` IS NULL)) THEN
            SELECT 117306 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(GROUP_CONCAT(TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)) ORDER BY p.`BirthDate`, p.`PersonID` SEPARATOR ', '), 255)
        INTO mynames FROM `tmpInviteChildren` t INNER JOIN `Persons` p ON p.`PersonID` = t.`PersonID`;
    START TRANSACTION;
    UPDATE `GuardianInvites` SET `Status` = 'revoked'
        WHERE `InvitedByUserID` = _UserID AND `Email` = myemail AND `Kind` = _Kind AND `Status` = 'pending';
    INSERT INTO `GuardianInvites` (`Kind`, `Email`, `Name`, `Relation`, `Level`, `TokenHash`, `InvitedByUserID`, `ExpiresAt`)
        VALUES (_Kind, myemail, LEFT(TRIM(IFNULL(_Name, '')), 100), myrelation, mylevel, _TokenHash, _UserID,
                NOW() + INTERVAL LEAST(GREATEST(IFNULL(_ExpiresDays, 14), 1), 60) DAY);
    SET myinvite = LAST_INSERT_ID();
    INSERT INTO `GuardianInviteChildren` (`InviteID`, `ChildPersonID`) SELECT myinvite, t.`PersonID` FROM `tmpInviteChildren` t;
    IF mytarget > 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            VALUES (mytarget, _UserID, 'guardian_invite', myinvite, LEFT(mynames, 255));
        SET mynotif = LAST_INSERT_ID();
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpInviteChildren`;
    SELECT 'result' AS _set, gi.`InviteID`, gi.`Kind`, gi.`Email`, gi.`Name`, gi.`Relation`, gi.`Level`,
        IF(mytarget > 0, 1, 0) AS `HasAccount`, IF(mytarget > 0, mytarget, NULL) AS `UserID`,
        IF(mytarget > 0, (SELECT u.`LangID` FROM `Users` u WHERE u.`UserID` = mytarget),
           (SELECT u.`LangID` FROM `Users` u WHERE u.`UserID` = _UserID)) AS `LangID`,
        gi.`ExpiresAt`,
        (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = _UserID) AS `InviterName`,
        mynames AS `Children`
        FROM `GuardianInvites` gi WHERE gi.`InviteID` = myinvite;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
