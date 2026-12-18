USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberSave`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberSave`(
    IN _UserID     INT UNSIGNED,
    IN _ClubID     INT UNSIGNED,      -- a new member's club; for a change the club comes FROM THE ROW
    IN _MemberID   INT UNSIGNED,      -- 0 = a new member
    IN _Name       VARCHAR(50),
    IN _Surname    VARCHAR(50),
    IN _OibMode    TINYINT UNSIGNED,  -- 0 keep | 1 set (_OibEnc + _OibHash) | 2 clear
    IN _OibEnc     VARCHAR(160),      -- the API's ciphertext; the proc never sees an OIB
    IN _OibHash    CHAR(64),          -- the keyed hash, scope 'member-oib:<ClubID>'
    IN _BirthDate  DATE,
    IN _Sex        VARCHAR(1),
    IN _Address    VARCHAR(200),
    IN _PostalCode VARCHAR(10),
    IN _City       VARCHAR(80),
    IN _JoinedDate DATE,
    IN _Category   VARCHAR(12),
    IN _Note       VARCHAR(1000),
    IN _MemberNo   INT UNSIGNED,      -- a new member only: 0 = the next free number
    IN _GroupIDs   VARCHAR(255),      -- a new member only: '3,5' or '' (a change of groups is ClubMemberGroupsSet)
    IN _Contacts   JSON               -- NULL = keep | [{ Name, Relation, Email, Phone, IsPayer }] = the whole new list (at most 6)
)
MyProc:BEGIN
    -- A MEMBER RECORD, new or changed (PLAN §4.1 step 2): THE PRESIDENT OR THE SECRETARY.
    --   * the member number: MemberNumberNext, inside this transaction (next free, never reused);
    --   * the OIB arrives encrypted with its keyed hash; the hash finds a duplicate in the club
    --     (117503) -- nothing here can read an OIB;
    --   * EVERY CHANGE OF A STATUTORY FIELD (Name, Surname, Oib, BirthDate, JoinedDate, Category)
    --     is a MemberChanges row: field, old, new, who, when (LeftDate: ClubMemberLeftSet);
    --   * missing data blocks nothing: only the name is required.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117010 not saved | 117501 no such
    --        member of a club of yours | 117502 a bad value (no name, a date in the future, joined
    --        before birth, category, sex, contacts) | 117503 that OIB is already a member here
    --        | 117504 that member number is taken | 117505 a group that is not an active group of
    --        this club's current season.
    -- Sets: member { MemberID, ClubID, MemberNo, Created }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT IFNULL(_ClubID, 0);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_MemberID, 0);
    DECLARE myno INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(50) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 50);
    DECLARE mysurname VARCHAR(50) DEFAULT LEFT(TRIM(IFNULL(_Surname, '')), 50);
    DECLARE mycategory VARCHAR(12) DEFAULT IFNULL(NULLIF(TRIM(IFNULL(_Category, '')), ''), 'active');
    DECLARE mysex VARCHAR(1) DEFAULT TRIM(IFNULL(_Sex, ''));
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mycount, myvalid INT DEFAULT 0;
    DECLARE myoldname, myoldsurname VARCHAR(50) DEFAULT '';
    DECLARE myoldenc VARCHAR(160) DEFAULT NULL;
    DECLARE myoldhash CHAR(64) DEFAULT NULL;
    DECLARE myoldbirth, myoldjoined DATE DEFAULT NULL;
    DECLARE myoldcategory VARCHAR(12) DEFAULT '';
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF myid > 0 THEN
        SET myclub = 0;
        SELECT m.`ClubID` INTO myclub FROM `ClubMembers` m WHERE m.`MemberID` = myid LIMIT 1;
        IF IFNULL(myclub, 0) = 0 THEN
            SELECT 117501 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT IF(myid > 0, 117501, 117001) AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myname = ''
       OR mycategory NOT IN ('active', 'supporting', 'honorary', 'executive')
       OR mysex NOT IN ('', 'm', 'f')
       OR (_BirthDate IS NOT NULL AND (_BirthDate > CURDATE() OR _BirthDate < '1900-01-01'))
       OR (_JoinedDate IS NOT NULL AND (_JoinedDate > CURDATE() OR _JoinedDate < '1900-01-01'))
       OR (_BirthDate IS NOT NULL AND _JoinedDate IS NOT NULL AND _JoinedDate < _BirthDate)
       OR IFNULL(_OibMode, 0) NOT IN (0, 1, 2)
       OR (IFNULL(_OibMode, 0) = 1 AND (IFNULL(_OibEnc, '') = '' OR IFNULL(_OibHash, '') NOT REGEXP '^[0-9a-f]{64}$'))
       OR (_Contacts IS NOT NULL AND (JSON_TYPE(_Contacts) <> 'ARRAY' OR JSON_LENGTH(_Contacts) > 6)) THEN
        SELECT 117502 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Contacts IS NOT NULL AND EXISTS (
        SELECT 1 FROM JSON_TABLE(_Contacts, '$[*]' COLUMNS (
                `Name` VARCHAR(200) PATH '$.Name' DEFAULT '""' ON EMPTY, `Relation` VARCHAR(30) PATH '$.Relation' DEFAULT '"other"' ON EMPTY)) j
        WHERE TRIM(IFNULL(j.`Name`, '')) = '' OR IFNULL(j.`Relation`, '') NOT IN ('mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other', 'self')) THEN
        SELECT 117502 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_OibMode, 0) = 1 AND EXISTS (SELECT 1 FROM `ClubMembers` m
            WHERE m.`ClubID` = myclub AND m.`OibHash` = _OibHash AND m.`MemberID` <> myid) THEN
        SELECT 117503 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid = 0 AND IFNULL(_GroupIDs, '') <> '' THEN
        IF _GroupIDs NOT REGEXP '^[0-9]+(,[0-9]+){0,19}$' THEN
            SELECT 117505 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(DISTINCT j.`id`), COUNT(DISTINCT g.`GroupID`) INTO mycount, myvalid
            FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = myclub AND g.`Active` = 1
                AND g.`SeasonID` IN (SELECT s.`SeasonID` FROM `Seasons` s WHERE s.`ClubID` = myclub AND s.`IsCurrent` = 1);
        IF myvalid <> mycount THEN
            SELECT 117505 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;

    START TRANSACTION;
    IF myid = 0 THEN
        CALL `MemberNumberNext`(myclub, IFNULL(_MemberNo, 0), myno);
        IF myno = 0 THEN
            ROLLBACK;
            SELECT 117504 AS exit_code; LEAVE MyProc;
        END IF;
        INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `OibEnc`, `OibHash`, `BirthDate`, `Sex`, `Address`, `PostalCode`,
                                   `City`, `JoinedDate`, `Category`, `Note`, `CreatedByUserID`)
            VALUES (myclub, myno, myname, mysurname, IF(_OibMode = 1, _OibEnc, NULL), IF(_OibMode = 1, _OibHash, NULL), _BirthDate, mysex,
                    LEFT(TRIM(IFNULL(_Address, '')), 200), LEFT(TRIM(IFNULL(_PostalCode, '')), 10), LEFT(TRIM(IFNULL(_City, '')), 80),
                    _JoinedDate, mycategory, LEFT(TRIM(IFNULL(_Note, '')), 1000), _UserID);
        SET myid = LAST_INSERT_ID(), mycreated = 1;
        IF IFNULL(_GroupIDs, '') <> '' THEN
            INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`)
                SELECT DISTINCT myid, j.`id`, CURDATE(), _UserID
                FROM JSON_TABLE(CONCAT('[', _GroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
        END IF;
    ELSE
        SELECT m.`MemberNo`, m.`Name`, m.`Surname`, m.`OibEnc`, m.`OibHash`, m.`BirthDate`, m.`JoinedDate`, m.`Category`
            INTO myno, myoldname, myoldsurname, myoldenc, myoldhash, myoldbirth, myoldjoined, myoldcategory
            FROM `ClubMembers` m WHERE m.`MemberID` = myid FOR UPDATE;
        -- The audit of the statutory fields: one row per field that really changed.
        INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
            SELECT myid, myclub, x.`Field`, x.`OldValue`, x.`NewValue`, _UserID, mybyname FROM (
                SELECT 'Name' AS `Field`, myoldname AS `OldValue`, myname AS `NewValue` FROM DUAL WHERE BINARY myoldname <> BINARY myname
                UNION ALL SELECT 'Surname', myoldsurname, mysurname FROM DUAL WHERE BINARY myoldsurname <> BINARY mysurname
                UNION ALL SELECT 'BirthDate', DATE_FORMAT(myoldbirth, '%Y-%m-%d'), DATE_FORMAT(_BirthDate, '%Y-%m-%d') FROM DUAL WHERE NOT (myoldbirth <=> _BirthDate)
                UNION ALL SELECT 'JoinedDate', DATE_FORMAT(myoldjoined, '%Y-%m-%d'), DATE_FORMAT(_JoinedDate, '%Y-%m-%d') FROM DUAL WHERE NOT (myoldjoined <=> _JoinedDate)
                UNION ALL SELECT 'Category', myoldcategory, mycategory FROM DUAL WHERE myoldcategory <> mycategory
                UNION ALL SELECT 'Oib', myoldenc, _OibEnc FROM DUAL WHERE _OibMode = 1 AND NOT (myoldhash <=> _OibHash)
                UNION ALL SELECT 'Oib', myoldenc, NULL FROM DUAL WHERE _OibMode = 2 AND myoldhash IS NOT NULL) x;
        UPDATE `ClubMembers` m SET
            m.`Name` = myname, m.`Surname` = mysurname,
            m.`OibEnc`  = CASE WHEN _OibMode = 1 AND NOT (myoldhash <=> _OibHash) THEN _OibEnc WHEN _OibMode = 2 THEN NULL ELSE m.`OibEnc` END,
            m.`OibHash` = CASE WHEN _OibMode = 1 THEN _OibHash WHEN _OibMode = 2 THEN NULL ELSE m.`OibHash` END,
            m.`BirthDate` = _BirthDate, m.`Sex` = mysex,
            m.`Address` = LEFT(TRIM(IFNULL(_Address, '')), 200), m.`PostalCode` = LEFT(TRIM(IFNULL(_PostalCode, '')), 10),
            m.`City` = LEFT(TRIM(IFNULL(_City, '')), 80), m.`JoinedDate` = _JoinedDate, m.`Category` = mycategory,
            m.`Note` = LEFT(TRIM(IFNULL(_Note, '')), 1000)
            WHERE m.`MemberID` = myid;
    END IF;
    IF _Contacts IS NOT NULL THEN
        DELETE FROM `MemberContacts` WHERE `MemberID` = myid;
        INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`)
            SELECT myid, j.`Ord`, LEFT(TRIM(j.`Name`), 100), j.`Relation`, LEFT(LOWER(TRIM(IFNULL(j.`Email`, ''))), 100), LEFT(TRIM(IFNULL(j.`Phone`, '')), 20),
                   IF(j.`IsPayer` IN ('1', 'true'), 1, 0)
            FROM JSON_TABLE(_Contacts, '$[*]' COLUMNS (
                `Ord` FOR ORDINALITY,
                `Name` VARCHAR(200) PATH '$.Name' DEFAULT '""' ON EMPTY,
                `Relation` VARCHAR(30) PATH '$.Relation' DEFAULT '"other"' ON EMPTY,
                `Email` VARCHAR(200) PATH '$.Email' DEFAULT '""' ON EMPTY,
                `Phone` VARCHAR(50) PATH '$.Phone' DEFAULT '""' ON EMPTY,
                `IsPayer` VARCHAR(5) PATH '$.IsPayer' DEFAULT '"0"' ON EMPTY)) j;
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'member' AS _set, myid AS `MemberID`, myclub AS `ClubID`, myno AS `MemberNo`, mycreated AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
