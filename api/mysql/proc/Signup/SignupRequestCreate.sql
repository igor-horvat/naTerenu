USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SignupRequestCreate`;
DELIMITER $$
CREATE PROCEDURE `SignupRequestCreate`(
    IN _UserID     INT UNSIGNED,
    IN _Slug       VARCHAR(60),
    IN _Who        VARCHAR(10),       -- child | self
    IN _PersonID   INT UNSIGNED,      -- child: a child I am already a guardian of (0 = typed)
    IN _Relation   VARCHAR(20),       -- child, typed: mother | father | legal_guardian
    IN _Name       VARCHAR(50),
    IN _Surname    VARCHAR(50),
    IN _BirthDate  DATE,
    IN _Sex        VARCHAR(1),
    IN _OibEnc     VARCHAR(160),      -- the API's ciphertext for THIS club (NULL = none); the proc never sees an OIB
    IN _OibHash    CHAR(64),
    IN _Address    VARCHAR(200),
    IN _PostalCode VARCHAR(10),
    IN _City       VARCHAR(80),
    IN _GroupID    INT UNSIGNED,      -- the group wanted (0 = the club decides)
    IN _Phone      VARCHAR(20),       -- the sender's
    IN _Contacts   JSON,              -- the other guardians: [{ Name, Relation, Email, Phone }] (at most 3)
    IN _Answers    JSON,              -- [{ QuestionID, Label, Kind, Value }] (checked against the form by the API)
    IN _Consents   JSON,              -- [{ Purpose, Given, Version }] (versions stamped by the API)
    IN _Note       VARCHAR(500),
    IN _DeviceID   VARCHAR(36),
    IN _AppName    VARCHAR(10),
    IN _Locale     VARCHAR(5)
)
MyProc:BEGIN
    -- A SIGN-UP REQUEST IS SENT (PLAN §3.3 steps 2-4; task 11) by a signed-in, VERIFIED account:
    -- a consent must belong to a person we can name. Only through an OPEN form of an ACTIVE club.
    --   child  the sender signs as the child's GUARDIAN. A child they already have is PICKED
    --          (_PersonID: PersonAccessCheck must say 'full' -- A HELPER CANNOT SIGN A CHILD UP,
    --          117302; the name, the date of birth and the sex come from the person); a typed
    --          child needs a name, a date of birth (under 18) and "I am mama / tata / skrbnik", and
    --          one that equals a child the sender already has (name and date of birth) is that child.
    --   self   an adult joins: 18 or over by the date of birth (a 16-17-year-old with an own
    --          account does not sign up alone: the guardian does, PLAN §3.3).
    -- THE GROUP WANTED must take new members and FIT THE AGE (BornFrom <= birth date <= BornTo;
    -- a missing limit is open). The legal-basis notice and the club's rules MUST be accepted.
    -- The president and the secretaries get the alert signup_request. Nothing is sent to a parent.
    -- Codes: 117104 e-mail not verified | 117562 no open form | 117301 / 117302 the picked child |
    --        117547 say mama, tata or skrbnik | 117564 the child's data | 117565 not of full age |
    --        117566 already a member there | 117567 a request already waits | 117568 the group
    --        takes no new members | 117569 the group is for another age | 117570 the notice and
    --        the rules | 117571 too many open requests | 117563 a bad list | 117010.
    -- Sets: request { RequestID, ClubID, Status, PersonID }, alerts.
    DECLARE myclub, myrequest, mylastnotif, myperson, myown INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myname VARCHAR(50) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 50);
    DECLARE mysurname VARCHAR(50) DEFAULT LEFT(TRIM(IFNULL(_Surname, '')), 50);
    DECLARE mybirth DATE DEFAULT _BirthDate;
    DECLARE mysex VARCHAR(1) DEFAULT IF(IFNULL(_Sex, '') IN ('m', 'f'), _Sex, '');
    DECLARE myrelation VARCHAR(20) DEFAULT IFNULL(_Relation, '');
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mygroup INT UNSIGNED DEFAULT NULLIF(IFNULL(_GroupID, 0), 0);
    DECLARE mybornfrom, mybornto DATE DEFAULT NULL;
    DECLARE mygroupok TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('SignupRequestCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _UserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL) THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`ClubID` INTO myclub FROM `Clubs` c INNER JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID`
        WHERE c.`Slug` = LOWER(TRIM(IFNULL(_Slug, ''))) AND c.`Status` = 'active' AND f.`Open` = 1 LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117562 AS exit_code; LEAVE MyProc;
    END IF;
    IF (_Contacts IS NOT NULL AND (JSON_TYPE(_Contacts) <> 'ARRAY' OR JSON_LENGTH(_Contacts) > 3))
       OR (_Answers IS NOT NULL AND (JSON_TYPE(_Answers) <> 'ARRAY' OR JSON_LENGTH(_Answers) > 20))
       OR _Consents IS NULL OR JSON_TYPE(_Consents) <> 'ARRAY' OR JSON_LENGTH(_Consents) > 8
       OR IFNULL(_Who, '') NOT IN ('child', 'self')
       OR (_OibEnc IS NOT NULL AND IFNULL(_OibHash, '') NOT REGEXP '^[0-9a-f]{64}$') THEN
        SELECT 117563 AS exit_code; LEAVE MyProc;
    END IF;
    -- Required to join: the notice was read and the club's rules are accepted.
    IF (SELECT COUNT(*) FROM JSON_TABLE(_Consents, '$[*]' COLUMNS (`Purpose` VARCHAR(30) PATH '$.Purpose', `Given` INT PATH '$.Given')) j
        WHERE j.`Purpose` IN ('notice', 'rules') AND j.`Given` = 1) <> 2 THEN
        SELECT 117570 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM JSON_TABLE(_Consents, '$[*]' COLUMNS (`Purpose` VARCHAR(30) PATH '$.Purpose', `Given` INT PATH '$.Given')) j
               WHERE j.`Purpose` NOT IN ('notice', 'rules', 'photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names')
                  OR j.`Given` NOT IN (0, 1) OR j.`Given` IS NULL) THEN
        SELECT 117563 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `PersonEnsureMember`(_UserID);
    SELECT p.`PersonID` INTO myown FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1;
    IF _Who = 'child' THEN
        IF IFNULL(_PersonID, 0) > 0 THEN
            -- A CHILD I ALREADY HAVE: only a guardian (level full) signs a child up and signs its consents.
            CALL `PersonAccessCheck`(_UserID, _PersonID, mylevel);
            IF mylevel = '' OR mylevel = 'own' THEN
                SELECT 117301 AS exit_code; LEAVE MyProc;
            END IF;
            IF mylevel <> 'full' THEN
                SELECT 117302 AS exit_code; LEAVE MyProc;
            END IF;
            SELECT p.`Name`, p.`Surname`, p.`BirthDate`, IF(mysex = '', p.`Sex`, mysex) INTO myname, mysurname, mybirth, mysex
                FROM `Persons` p WHERE p.`PersonID` = _PersonID;
            SELECT IF(g.`Relation` IN ('mother', 'father', 'legal_guardian'), g.`Relation`, 'legal_guardian') INTO myrelation
                FROM `Guardians` g WHERE g.`ChildPersonID` = _PersonID AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL LIMIT 1;
            SET myperson = _PersonID;
        ELSE
            IF myrelation NOT IN ('mother', 'father', 'legal_guardian') THEN
                SELECT 117547 AS exit_code; LEAVE MyProc;
            END IF;
            -- The same child typed again is the child they have (never a second person).
            SELECT p.`PersonID` INTO myperson FROM `Persons` p
                INNER JOIN `Guardians` g ON g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
                WHERE p.`Name` = myname AND p.`Surname` = mysurname AND p.`BirthDate` <=> mybirth ORDER BY p.`PersonID` LIMIT 1;
            SET myperson = IFNULL(myperson, 0);
        END IF;
        IF myname = '' OR mybirth IS NULL OR mybirth > CURDATE() OR mybirth < '1900-01-01' OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) >= 18 THEN
            SELECT 117564 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        IF myname = '' OR mybirth IS NULL OR mybirth > CURDATE() OR mybirth < '1900-01-01' OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) < 18 THEN
            SELECT 117565 AS exit_code; LEAVE MyProc;
        END IF;
        SET myperson = myown, myrelation = '';
    END IF;
    IF myperson > 0 AND EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`ClubID` = myclub AND m.`PersonID` = myperson AND m.`LeftDate` IS NULL) THEN
        SELECT 117566 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `SignupRequests` r WHERE r.`ClubID` = myclub AND r.`ByUserID` = _UserID AND r.`Status` = 'open'
               AND ((myperson > 0 AND r.`PersonID` = myperson) OR (r.`Name` = myname AND r.`Surname` = mysurname AND r.`BirthDate` <=> mybirth))) THEN
        SELECT 117567 AS exit_code; LEAVE MyProc;
    END IF;
    IF (SELECT COUNT(*) FROM `SignupRequests` r WHERE r.`ByUserID` = _UserID AND r.`Status` = 'open') >= 10 THEN
        SELECT 117571 AS exit_code; LEAVE MyProc;
    END IF;
    IF mygroup IS NOT NULL THEN
        SELECT 1, g.`BornFrom`, g.`BornTo` INTO mygroupok, mybornfrom, mybornto FROM `ClubGroups` g
            INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
            WHERE g.`GroupID` = mygroup AND g.`ClubID` = myclub AND g.`Active` = 1 AND g.`TakesNewMembers` = 1 LIMIT 1;
        IF mygroupok = 0 THEN
            SELECT 117568 AS exit_code; LEAVE MyProc;
        END IF;
        -- THE AGE FILTER (signupRules.ts groupFitsBirth): a missing limit is open.
        IF (mybornfrom IS NOT NULL AND mybirth < mybornfrom) OR (mybornto IS NOT NULL AND mybirth > mybornto) THEN
            SELECT 117569 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    INSERT INTO `SignupRequests` (`ClubID`, `ByUserID`, `ByName`, `Who`, `PersonID`, `Relation`, `Name`, `Surname`, `BirthDate`, `Sex`, `OibEnc`, `OibHash`,
            `Address`, `PostalCode`, `City`, `GroupID`, `Phone`, `Contacts`, `Answers`, `Consents`, `Note`, `DeviceID`, `AppName`, `Locale`)
        VALUES (myclub, _UserID, mybyname, _Who, NULLIF(myperson, 0), myrelation, myname, mysurname, mybirth, mysex, _OibEnc, IF(_OibEnc IS NULL, NULL, _OibHash),
            LEFT(TRIM(IFNULL(_Address, '')), 200), LEFT(TRIM(IFNULL(_PostalCode, '')), 10), LEFT(TRIM(IFNULL(_City, '')), 80), mygroup,
            LEFT(TRIM(IFNULL(_Phone, '')), 20), _Contacts, _Answers, _Consents, LEFT(TRIM(IFNULL(_Note, '')), 500),
            LEFT(IFNULL(_DeviceID, ''), 36), LEFT(IFNULL(_AppName, ''), 10), LEFT(IFNULL(_Locale, ''), 5));
    SET myrequest = LAST_INSERT_ID();
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT r.`UserID`, _UserID, 'signup_request', myclub, LEFT(TRIM(CONCAT(myname, ' ', mysurname)), 255)
        FROM `ClubRoles` r WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('president', 'secretary') AND r.`UserID` <> _UserID;
    COMMIT;
    SELECT 'request' AS _set, myrequest AS `RequestID`, myclub AS `ClubID`, 'open' AS `Status`, NULLIF(myperson, 0) AS `PersonID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'signup_request' AND n.`RefID` = myclub AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
