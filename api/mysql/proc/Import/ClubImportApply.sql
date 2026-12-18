USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubImportApply`;
DELIMITER $$
CREATE PROCEDURE `ClubImportApply`(
    IN _UserID      INT UNSIGNED,
    IN _BatchID     INT UNSIGNED,
    IN _Fingerprint CHAR(64),         -- of the check the API has just run again on the kept file
    IN _Rows        JSON,             -- the rows to write (below): made by the API from the kept file, never by a client
    IN _Refused     JSON              -- [{ r, s, e }]: row numbers and reason keys, never a cell
)
MyProc:BEGIN
    -- APPLY AN IMPORT (PLAN §4.1 step 3, §5.12; task 09): THE PRESIDENT OR THE SECRETARY of the
    -- batch's club. ONE TRANSACTION PER BATCH: every row goes in, or none does.
    --   * the batch must be 'checked' and _Fingerprint must be the dry run's (117528: the members
    --     changed since the check -- the secretary looks at a new dry run first);
    --   * a NEW row ('n'): the member number through MemberNumberNext (the file's number when it
    --     has one -- the counter then moves past the highest -- else the next free), the record,
    --     its groups and contacts;
    --   * a CHANGED row ('c'): ONLY THE FIELDS THE ROW CARRIES are set (a key that is absent keeps
    --     the value), and EVERY CHANGE OF A STATUTORY FIELD IS A MemberChanges ROW, as in
    --     ClubMemberSave; `g` is the member's groups from today (rows closed and opened, never
    --     deleted); `c` updates a contact by its id or adds one;
    --   * the OIB arrives as ciphertext with its keyed hash (the API's FieldCryptoService): nothing
    --     here can read one; a hash another member has stops the batch;
    --   * NOTHING IS SENT: no invitation, no alert, no mail.
    -- A row: { r, k: 'n' | 'c', id, no, Name, Surname, OibEnc, OibHash, BirthDate, Sex, Address, PostalCode, City,
    --          JoinedDate, Category, Note, g: [GroupID], c: [{ id, Name, Relation, Email, Phone, IsPayer }] }.
    -- Codes: 117525 no such import of a club of yours | 117002 | 117003 closed | 117004 paused
    --        | 117526 applied or abandoned already, or never checked | 117528 the list changed since
    --        the check | 117529 nothing to import | 117010 not saved.
    -- Sets: batch { BatchID, ClubID, FileName, RowsTotal, RowsNew, RowsChanged, RowsDuplicate, RowsWrong, RowsSkipped, RowsWarning, AppliedAt }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mybatch VARCHAR(10) DEFAULT '';
    DECLARE myprint CHAR(64) DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mydone, myfail TINYINT UNSIGNED DEFAULT 0;
    DECLARE myid, myno, myrid, myrno INT UNSIGNED DEFAULT 0;
    DECLARE mycount, myord, mynew, mychanged INT DEFAULT 0;
    DECLARE myrk VARCHAR(1) DEFAULT '';
    DECLARE myrname, myrsurname, myoldname, myoldsurname VARCHAR(50) DEFAULT NULL;
    DECLARE myrenc, myoldenc VARCHAR(160) DEFAULT NULL;
    DECLARE myrhash, myoldhash CHAR(64) DEFAULT NULL;
    DECLARE myrbirth, myrjoined, myoldbirth, myoldjoined DATE DEFAULT NULL;
    DECLARE myrsex VARCHAR(1) DEFAULT NULL;
    DECLARE myraddress VARCHAR(200) DEFAULT NULL;
    DECLARE myrpostal VARCHAR(10) DEFAULT NULL;
    DECLARE myrcity VARCHAR(80) DEFAULT NULL;
    DECLARE myrcategory, myoldcategory VARCHAR(12) DEFAULT NULL;
    DECLARE myrnote VARCHAR(1000) DEFAULT NULL;
    DECLARE myrg, myrc JSON DEFAULT NULL;
    DECLARE mycur CURSOR FOR
        SELECT j.`k`, j.`id`, j.`no`, j.`Name`, j.`Surname`, j.`OibEnc`, j.`OibHash`, j.`BirthDate`, j.`Sex`, j.`Address`, j.`PostalCode`, j.`City`,
               j.`JoinedDate`, j.`Category`, j.`Note`, j.`g`, j.`c`
        FROM JSON_TABLE(_Rows, '$[*]' COLUMNS (
            `k` VARCHAR(1) PATH '$.k', `id` INT UNSIGNED PATH '$.id' DEFAULT '0' ON EMPTY, `no` INT UNSIGNED PATH '$.no' DEFAULT '0' ON EMPTY,
            `Name` VARCHAR(50) PATH '$.Name', `Surname` VARCHAR(50) PATH '$.Surname', `OibEnc` VARCHAR(160) PATH '$.OibEnc',
            `OibHash` CHAR(64) PATH '$.OibHash', `BirthDate` DATE PATH '$.BirthDate', `Sex` VARCHAR(1) PATH '$.Sex',
            `Address` VARCHAR(200) PATH '$.Address', `PostalCode` VARCHAR(10) PATH '$.PostalCode', `City` VARCHAR(80) PATH '$.City',
            `JoinedDate` DATE PATH '$.JoinedDate', `Category` VARCHAR(12) PATH '$.Category', `Note` VARCHAR(1000) PATH '$.Note',
            `g` JSON PATH '$.g', `c` JSON PATH '$.c')) j;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubImportApply: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT b.`ClubID` INTO myclub FROM `ImportBatches` b WHERE b.`BatchID` = _BatchID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117525 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117525 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Rows IS NULL OR JSON_TYPE(_Rows) <> 'ARRAY' OR (_Refused IS NOT NULL AND JSON_TYPE(_Refused) <> 'ARRAY') THEN
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    IF JSON_LENGTH(_Rows) = 0 THEN
        SELECT 117529 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;

    START TRANSACTION;
    -- The batch's row is locked first: a second "apply" of the same batch waits, then finds it applied.
    SELECT b.`Status`, b.`Fingerprint` INTO mybatch, myprint FROM `ImportBatches` b WHERE b.`BatchID` = _BatchID FOR UPDATE;
    IF mybatch <> 'checked' THEN
        ROLLBACK;
        SELECT 117526 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT (myprint <=> _Fingerprint) THEN
        ROLLBACK;
        SELECT 117528 AS exit_code; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    OPEN mycur;
    MyRows: LOOP
        FETCH mycur INTO myrk, myrid, myrno, myrname, myrsurname, myrenc, myrhash, myrbirth, myrsex, myraddress, myrpostal, myrcity,
                         myrjoined, myrcategory, myrnote, myrg, myrc;
        IF mydone = 1 THEN
            LEAVE MyRows;
        END IF;
        IF myrhash IS NOT NULL AND (IFNULL(myrenc, '') = '' OR myrhash NOT REGEXP '^[0-9a-f]{64}$'
                OR EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`ClubID` = myclub AND m.`OibHash` = myrhash AND m.`MemberID` <> IFNULL(myrid, 0))) THEN
            SET myfail = 1; LEAVE MyRows;
        END IF;
        IF myrk = 'n' THEN
            IF TRIM(IFNULL(myrname, '')) = '' THEN
                SET myfail = 1; LEAVE MyRows;
            END IF;
            CALL `MemberNumberNext`(myclub, IFNULL(myrno, 0), myno);
            IF myno = 0 THEN
                SET myfail = 1; LEAVE MyRows;
            END IF;
            INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `OibEnc`, `OibHash`, `BirthDate`, `Sex`, `Address`, `PostalCode`,
                                       `City`, `JoinedDate`, `Category`, `Note`, `CreatedByUserID`)
                VALUES (myclub, myno, TRIM(myrname), TRIM(IFNULL(myrsurname, '')), IF(myrhash IS NULL, NULL, myrenc), myrhash, myrbirth, IFNULL(myrsex, ''),
                        IFNULL(myraddress, ''), IFNULL(myrpostal, ''), IFNULL(myrcity, ''), myrjoined, IFNULL(myrcategory, 'active'),
                        IFNULL(myrnote, ''), _UserID);
            SET myid = LAST_INSERT_ID(), mynew = mynew + 1;
        ELSEIF myrk = 'c' THEN
            SET myid = 0;
            SELECT m.`MemberID`, m.`Name`, m.`Surname`, m.`OibEnc`, m.`OibHash`, m.`BirthDate`, m.`JoinedDate`, m.`Category`
                INTO myid, myoldname, myoldsurname, myoldenc, myoldhash, myoldbirth, myoldjoined, myoldcategory
                FROM `ClubMembers` m WHERE m.`MemberID` = myrid AND m.`ClubID` = myclub AND m.`LeftDate` IS NULL FOR UPDATE;
            SET mydone = 0;
            IF myid = 0 THEN
                SET myfail = 1; LEAVE MyRows;
            END IF;
            -- The audit of the statutory fields: one row per field that really changes.
            INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
                SELECT myid, myclub, x.`Field`, x.`OldValue`, x.`NewValue`, _UserID, mybyname FROM (
                    SELECT 'Name' AS `Field`, myoldname AS `OldValue`, TRIM(myrname) AS `NewValue` FROM DUAL
                        WHERE myrname IS NOT NULL AND BINARY myoldname <> BINARY TRIM(myrname)
                    UNION ALL SELECT 'Surname', myoldsurname, TRIM(myrsurname) FROM DUAL WHERE myrsurname IS NOT NULL AND BINARY myoldsurname <> BINARY TRIM(myrsurname)
                    UNION ALL SELECT 'BirthDate', DATE_FORMAT(myoldbirth, '%Y-%m-%d'), DATE_FORMAT(myrbirth, '%Y-%m-%d') FROM DUAL
                        WHERE myrbirth IS NOT NULL AND NOT (myoldbirth <=> myrbirth)
                    UNION ALL SELECT 'JoinedDate', DATE_FORMAT(myoldjoined, '%Y-%m-%d'), DATE_FORMAT(myrjoined, '%Y-%m-%d') FROM DUAL
                        WHERE myrjoined IS NOT NULL AND NOT (myoldjoined <=> myrjoined)
                    UNION ALL SELECT 'Category', myoldcategory, myrcategory FROM DUAL WHERE myrcategory IS NOT NULL AND myoldcategory <> myrcategory
                    UNION ALL SELECT 'Oib', myoldenc, myrenc FROM DUAL WHERE myrhash IS NOT NULL AND NOT (myoldhash <=> myrhash)) x;
            UPDATE `ClubMembers` m SET
                m.`Name` = IFNULL(TRIM(myrname), m.`Name`), m.`Surname` = IFNULL(TRIM(myrsurname), m.`Surname`),
                m.`OibEnc` = IF(myrhash IS NOT NULL AND NOT (myoldhash <=> myrhash), myrenc, m.`OibEnc`),
                m.`OibHash` = IFNULL(myrhash, m.`OibHash`),
                m.`BirthDate` = IFNULL(myrbirth, m.`BirthDate`), m.`Sex` = IFNULL(myrsex, m.`Sex`),
                m.`Address` = IFNULL(myraddress, m.`Address`), m.`PostalCode` = IFNULL(myrpostal, m.`PostalCode`), m.`City` = IFNULL(myrcity, m.`City`),
                m.`JoinedDate` = IFNULL(myrjoined, m.`JoinedDate`), m.`Category` = IFNULL(myrcategory, m.`Category`),
                m.`Note` = IFNULL(myrnote, m.`Note`)
                WHERE m.`MemberID` = myid;
            SET mychanged = mychanged + 1;
        ELSE
            SET myfail = 1; LEAVE MyRows;
        END IF;
        -- The groups from today: only active groups of the club's current season.
        IF myrg IS NOT NULL AND JSON_TYPE(myrg) = 'ARRAY' AND JSON_LENGTH(myrg) > 0 THEN
            SELECT COUNT(*) INTO mycount
                FROM JSON_TABLE(myrg, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
                LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = myclub AND g.`Active` = 1
                    AND g.`SeasonID` IN (SELECT s.`SeasonID` FROM `Seasons` s WHERE s.`ClubID` = myclub AND s.`IsCurrent` = 1)
                WHERE g.`GroupID` IS NULL;
            IF mycount > 0 THEN
                SET myfail = 1; LEAVE MyRows;
            END IF;
            UPDATE `MemberGroups` mg SET mg.`ToDate` = GREATEST(CURDATE(), mg.`FromDate`)
                WHERE mg.`MemberID` = myid AND mg.`ToDate` IS NULL
                  AND mg.`GroupID` NOT IN (SELECT j.`id` FROM JSON_TABLE(myrg, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j);
            INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`)
                SELECT DISTINCT myid, j.`id`, CURDATE(), _UserID
                FROM JSON_TABLE(myrg, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
                WHERE NOT EXISTS (SELECT 1 FROM `MemberGroups` o WHERE o.`MemberID` = myid AND o.`GroupID` = j.`id` AND o.`ToDate` IS NULL);
        END IF;
        -- The contacts as the club has them: one of the member's own by its id, or a new one after the last.
        IF myrc IS NOT NULL AND JSON_TYPE(myrc) = 'ARRAY' AND JSON_LENGTH(myrc) > 0 THEN
            UPDATE `MemberContacts` k
                INNER JOIN JSON_TABLE(myrc, '$[*]' COLUMNS (
                    `id` INT UNSIGNED PATH '$.id' DEFAULT '0' ON EMPTY, `Name` VARCHAR(100) PATH '$.Name', `Relation` VARCHAR(30) PATH '$.Relation',
                    `Email` VARCHAR(100) PATH '$.Email', `Phone` VARCHAR(20) PATH '$.Phone')) j ON j.`id` = k.`ContactID`
                SET k.`Name` = IFNULL(NULLIF(TRIM(j.`Name`), ''), k.`Name`), k.`Relation` = IFNULL(j.`Relation`, k.`Relation`),
                    k.`Email` = LOWER(TRIM(IFNULL(j.`Email`, k.`Email`))), k.`Phone` = TRIM(IFNULL(j.`Phone`, k.`Phone`))
                WHERE k.`MemberID` = myid AND j.`id` > 0;
            SELECT IFNULL(MAX(k.`Ord`), 0), COUNT(*) INTO myord, mycount FROM `MemberContacts` k WHERE k.`MemberID` = myid;
            INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`)
                SELECT myid, myord + j.`n`, LEFT(TRIM(j.`Name`), 100), j.`Relation`, LOWER(TRIM(IFNULL(j.`Email`, ''))), TRIM(IFNULL(j.`Phone`, '')),
                       IF(j.`IsPayer` = 1, 1, 0)
                FROM JSON_TABLE(myrc, '$[*]' COLUMNS (
                    `n` FOR ORDINALITY, `id` INT UNSIGNED PATH '$.id' DEFAULT '0' ON EMPTY, `Name` VARCHAR(100) PATH '$.Name',
                    `Relation` VARCHAR(30) PATH '$.Relation', `Email` VARCHAR(100) PATH '$.Email', `Phone` VARCHAR(20) PATH '$.Phone',
                    `IsPayer` TINYINT UNSIGNED PATH '$.IsPayer' DEFAULT '0' ON EMPTY)) j
                WHERE j.`id` = 0 AND TRIM(IFNULL(j.`Name`, '')) <> '';
            IF (SELECT COUNT(*) FROM `MemberContacts` k WHERE k.`MemberID` = myid) > 6 THEN
                SET myfail = 1; LEAVE MyRows;
            END IF;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    IF myfail = 1 THEN
        ROLLBACK;
        SELECT 117528 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ImportBatches` b SET b.`Status` = 'applied', b.`AppliedAt` = NOW(), b.`RowsNew` = mynew, b.`RowsChanged` = mychanged,
        b.`Refused` = _Refused, b.`ByUserID` = _UserID, b.`ByName` = IFNULL(mybyname, '')
        WHERE b.`BatchID` = _BatchID;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'batch' AS _set, b.`BatchID`, b.`ClubID`, b.`FileName`, b.`RowsTotal`, b.`RowsNew`, b.`RowsChanged`, b.`RowsDuplicate`, b.`RowsWrong`,
           b.`RowsSkipped`, b.`RowsWarning`, b.`AppliedAt`
        FROM `ImportBatches` b WHERE b.`BatchID` = _BatchID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
