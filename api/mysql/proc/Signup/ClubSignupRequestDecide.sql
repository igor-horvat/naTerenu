USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupRequestDecide`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupRequestDecide`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED,
    IN _Action    VARCHAR(10),       -- approve | refuse | question
    IN _GroupID   INT UNSIGNED,      -- approve: the group (0 = the one the request wanted)
    IN _Text      VARCHAR(500)       -- refuse: the reason (required) | question: the question (required)
)
MyProc:BEGIN
    -- THE SECRETARY DECIDES A SIGN-UP REQUEST (PLAN §3.3 step 4; task 11): the president or the
    -- secretary of the request's club; only an OPEN request.
    --   approve   INTO A GROUP, in ONE transaction:
    --             * a MEMBER RECORD is made from the request -- THE NEXT MEMBER NUMBER
    --               (MemberNumberNext), TODAY AS THE JOINING DATE, the OIB as the form sent it
    --               (117503 when that OIB is already a member here), the address;
    --             * its contacts: the sender's own row first (their account's e-mail, the phone they
    --               typed; the payer), then the other guardians as typed;
    --             * the open stay in the group;
    --             * IT IS CLAIMED AT ONCE: MemberClaimApply -- for a child the person is MADE, or
    --               MATCHED to the child the sender already has (the one picked on the form, or the
    --               same name and date of birth), and THE SENDER IS ITS GUARDIAN (level full); for
    --               'self' the person is the sender's own;
    --             * THE CONSENTS SIGNED ON THE FORM become MemberConsents rows, signed by the
    --               sender at the time the form was sent, from the form's device.
    --   refuse    with a reason; the OIB typed on the form is cleared.
    --   question  the club asks something back: the request STAYS OPEN and the sender answers
    --             (SignupRequestAnswer).
    -- The sender gets the alert signup_decided / signup_question (and a mail, from the API). A club
    -- that is not active approves nothing (MemberClaimApply asks ClubSendCheck 'parents').
    -- Codes: 117572 no such open request of a club of yours | 117002 | 117003 | 117004 | 117576 no
    --        reason / no question | 117577 not an active group of the current season | 117503 the
    --        OIB is another member's | 117566 that person is already a member | MemberClaimApply's
    --        (117009, 117544, 117545, 117303 ...) | 117010.
    -- Sets: result { RequestID, ClubID, Action, Status, MemberID, MemberNo, PersonID, ByUserID,
    --       AskerEmail, LangID, ClubName, MemberName, GroupName, Text }, alerts.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myasker, mymember, myno, myperson, mymatch, mynotif INT UNSIGNED DEFAULT 0;
    DECLARE mygroup INT UNSIGNED DEFAULT IFNULL(_GroupID, 0);
    DECLARE mywho VARCHAR(10) DEFAULT '';
    DECLARE myrelation VARCHAR(20) DEFAULT '';
    DECLARE myname, mysurname VARCHAR(50) DEFAULT '';
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mysex VARCHAR(1) DEFAULT '';
    DECLARE myenc VARCHAR(160) DEFAULT NULL;
    DECLARE myhash CHAR(64) DEFAULT NULL;
    DECLARE myaddress VARCHAR(200) DEFAULT '';
    DECLARE mypostal VARCHAR(10) DEFAULT '';
    DECLARE mycity VARCHAR(80) DEFAULT '';
    DECLARE myphone VARCHAR(20) DEFAULT '';
    DECLARE mycontacts, myconsents JSON DEFAULT NULL;
    DECLARE mysentat DATETIME DEFAULT NULL;
    DECLARE mydevice VARCHAR(36) DEFAULT '';
    DECLARE myapp VARCHAR(10) DEFAULT '';
    DECLARE mylocale VARCHAR(5) DEFAULT '';
    DECLARE myaskername, mybyname VARCHAR(101) DEFAULT '';
    DECLARE myaskermail VARCHAR(100) DEFAULT '';
    DECLARE mytext VARCHAR(500) DEFAULT TRIM(IFNULL(_Text, ''));
    DECLARE mytype VARCHAR(20) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubSignupRequestDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, IFNULL(r.`ByUserID`, 0), r.`ByName`, r.`Who`, r.`Relation`, IFNULL(r.`PersonID`, 0), r.`Name`, r.`Surname`, r.`BirthDate`, r.`Sex`,
           r.`OibEnc`, r.`OibHash`, r.`Address`, r.`PostalCode`, r.`City`, IF(mygroup = 0, IFNULL(r.`GroupID`, 0), mygroup), r.`Phone`, r.`Contacts`, r.`Consents`,
           r.`CreatedAt`, r.`DeviceID`, r.`AppName`, r.`Locale`
        INTO myclub, myasker, myaskername, mywho, myrelation, mymatch, myname, mysurname, mybirth, mysex,
             myenc, myhash, myaddress, mypostal, mycity, mygroup, myphone, mycontacts, myconsents, mysentat, mydevice, myapp, mylocale
        FROM `SignupRequests` r WHERE r.`RequestID` = _RequestID AND r.`Status` = 'open' LIMIT 1;
    CALL `ClubAccessGet`(IFNULL(myclub, 0), _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(myclub, 0) = 0 OR myrole = 0 THEN
        SELECT 117572 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Action, '') NOT IN ('approve', 'refuse', 'question') OR (_Action IN ('refuse', 'question') AND mytext = '') THEN
        SELECT 117576 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT LOWER(u.`Email`) INTO myaskermail FROM `Users` u WHERE u.`UserID` = myasker AND u.`DeletedAt` IS NULL LIMIT 1;
    SET myaskermail = IFNULL(myaskermail, '');
    IF _Action = 'approve' THEN
        IF myasker = 0 OR myaskermail = '' THEN
            -- The sender's account is gone: nobody would be the guardian. (An erase withdraws open requests.)
            SELECT 117572 AS exit_code; LEAVE MyProc;
        END IF;
        IF mygroup = 0 OR NOT EXISTS (SELECT 1 FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                                      WHERE g.`GroupID` = mygroup AND g.`ClubID` = myclub AND g.`Active` = 1) THEN
            SELECT 117577 AS exit_code; LEAVE MyProc;
        END IF;
        IF myhash IS NOT NULL AND EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`ClubID` = myclub AND m.`OibHash` = myhash) THEN
            SELECT 117503 AS exit_code; LEAVE MyProc;
        END IF;
        -- "The person is made or matched": the child picked on the form, else a child of the sender's
        -- with the same name and date of birth (added since the form was sent).
        IF mywho = 'child' THEN
            IF mymatch > 0 AND NOT EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = mymatch AND g.`AdultUserID` = myasker
                                           AND g.`EndedAt` IS NULL AND g.`Level` = 'full') THEN
                SET mymatch = 0;
            END IF;
            IF mymatch = 0 THEN
                SELECT p.`PersonID` INTO mymatch FROM `Persons` p
                    INNER JOIN `Guardians` g ON g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = myasker AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
                    WHERE p.`Name` = myname AND p.`Surname` = mysurname AND p.`BirthDate` <=> mybirth ORDER BY p.`PersonID` LIMIT 1;
                SET mymatch = IFNULL(mymatch, 0);
            END IF;
            IF mymatch > 0 THEN
                -- The record must read as the person does, or the match is refused (MemberClaimApply).
                SELECT p.`Name`, p.`Surname`, p.`BirthDate` INTO myname, mysurname, mybirth FROM `Persons` p WHERE p.`PersonID` = mymatch;
            END IF;
            IF mymatch > 0 AND EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`ClubID` = myclub AND m.`PersonID` = mymatch) THEN
                SELECT 117566 AS exit_code; LEAVE MyProc;
            END IF;
        ELSEIF EXISTS (SELECT 1 FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                       WHERE m.`ClubID` = myclub AND p.`UserID` = myasker) THEN
            SELECT 117566 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;

    START TRANSACTION;
    IF _Action = 'approve' THEN
        CALL `MemberNumberNext`(myclub, 0, myno);
        INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `OibEnc`, `OibHash`, `BirthDate`, `Sex`, `Address`, `PostalCode`, `City`,
                                   `JoinedDate`, `Category`, `CreatedByUserID`)
            VALUES (myclub, myno, myname, mysurname, myenc, myhash, mybirth, mysex, myaddress, mypostal, mycity, CURDATE(), 'active', _UserID);
        SET mymember = LAST_INSERT_ID();
        -- The sender's own contact row (theirs to change from now on: MemberContactMineSet), then the others.
        INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`, `UserID`)
            VALUES (mymember, 1, LEFT(myaskername, 100), IF(mywho = 'self', 'self', IF(myrelation = '', 'other', myrelation)), LEFT(myaskermail, 100), myphone, 1, myasker);
        IF mycontacts IS NOT NULL THEN
            INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`)
                SELECT mymember, j.`Ord` + 1, LEFT(TRIM(j.`Name`), 100),
                       IF(j.`Relation` IN ('mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other'), j.`Relation`, 'other'),
                       LEFT(LOWER(TRIM(IFNULL(j.`Email`, ''))), 100), LEFT(TRIM(IFNULL(j.`Phone`, '')), 20), 0
                FROM JSON_TABLE(mycontacts, '$[*]' COLUMNS (
                    `Ord` FOR ORDINALITY,
                    `Name` VARCHAR(200) PATH '$.Name' DEFAULT '""' ON EMPTY,
                    `Relation` VARCHAR(30) PATH '$.Relation' DEFAULT '"other"' ON EMPTY,
                    `Email` VARCHAR(200) PATH '$.Email' DEFAULT '""' ON EMPTY,
                    `Phone` VARCHAR(50) PATH '$.Phone' DEFAULT '""' ON EMPTY)) j
                -- (a JSON_TABLE text column has the connection's collation, not the tables': say which one compares)
                WHERE TRIM(j.`Name`) <> '' AND LOWER(TRIM(IFNULL(j.`Email`, ''))) COLLATE utf8mb4_unicode_ci <> myaskermail;
        END IF;
        INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`) VALUES (mymember, mygroup, CURDATE(), _UserID);
        -- CLAIMED AT ONCE, THE SENDER AS GUARDIAN (or the member themself): the one place a record gets its person.
        CALL `MemberClaimApply`(mymember, myasker, IF(mywho = 'self', 'self', 'guardian'), myrelation, mymatch, 0, myperson, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        -- THE CONSENTS SIGNED ON THE FORM: one row each, signed by the sender when the form was sent.
        INSERT INTO `MemberConsents` (`MemberID`, `ClubID`, `Purpose`, `Given`, `TextVersion`, `SignedByUserID`, `SignedByName`, `SignedAs`, `SignedAt`,
                                      `DeviceID`, `AppName`, `Locale`, `Source`, `SignupRequestID`)
            SELECT mymember, myclub, j.`Purpose`, IF(j.`Given` = 1, 1, 0), LEFT(IFNULL(j.`Version`, ''), 20), myasker, myaskername,
                   IF(mywho = 'self', 'self', 'guardian'), mysentat, mydevice, myapp, mylocale, 'signup', _RequestID
            FROM JSON_TABLE(myconsents, '$[*]' COLUMNS (
                `Ord` FOR ORDINALITY,
                `Purpose` VARCHAR(30) PATH '$.Purpose',
                `Given` INT PATH '$.Given',
                `Version` VARCHAR(40) PATH '$.Version' DEFAULT '""' ON EMPTY)) j
            WHERE j.`Purpose` IN ('notice', 'rules', 'photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names')
            ORDER BY j.`Ord`;
        UPDATE `SignupRequests` SET `Status` = 'approved', `MemberID` = mymember, `PersonID` = myperson, `GroupID` = mygroup,
               `DecidedByUserID` = _UserID, `DecidedByName` = mybyname, `DecideReason` = LEFT(mytext, 300), `DecidedAt` = NOW()
            WHERE `RequestID` = _RequestID;
        SET mytype = 'signup_decided';
    ELSEIF _Action = 'refuse' THEN
        UPDATE `SignupRequests` SET `Status` = 'refused', `OibEnc` = NULL, `OibHash` = NULL,
               `DecidedByUserID` = _UserID, `DecidedByName` = mybyname, `DecideReason` = LEFT(mytext, 300), `DecidedAt` = NOW()
            WHERE `RequestID` = _RequestID;
        SET mytype = 'signup_decided';
    ELSE
        UPDATE `SignupRequests` SET `Question` = mytext, `QuestionAt` = NOW(), `QuestionByName` = mybyname WHERE `RequestID` = _RequestID;
        SET mytype = 'signup_question';
    END IF;
    IF myasker > 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT myasker, _UserID, mytype, _RequestID, LEFT(CONCAT(c.`ShortName`, ': ', TRIM(CONCAT(myname, ' ', mysurname))), 255)
            FROM `Clubs` c WHERE c.`ClubID` = myclub;
        SET mynotif = LAST_INSERT_ID();
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'result' AS _set, _RequestID AS `RequestID`, myclub AS `ClubID`, _Action AS `Action`,
        CASE _Action WHEN 'approve' THEN 'approved' WHEN 'refuse' THEN 'refused' ELSE 'open' END AS `Status`,
        NULLIF(mymember, 0) AS `MemberID`, NULLIF(myno, 0) AS `MemberNo`, NULLIF(myperson, 0) AS `PersonID`, myasker AS `ByUserID`,
        myaskermail AS `AskerEmail`, (SELECT u.`LangID` FROM `Users` u WHERE u.`UserID` = myasker) AS `LangID`,
        c.`ShortName` AS `ClubName`, TRIM(CONCAT(myname, ' ', mysurname)) AS `MemberName`,
        IFNULL((SELECT g.`Name` FROM `ClubGroups` g WHERE g.`GroupID` = mygroup), '') AS `GroupName`, mytext AS `Text`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
