USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatementImport`;
DELIMITER $$
CREATE PROCEDURE `ClubStatementImport`(
    IN _UserID         INT UNSIGNED,
    IN _ClubID         INT UNSIGNED,
    IN _BankAccountID  INT UNSIGNED,
    IN _Format         VARCHAR(8),        -- camt053 | csv
    IN _FileName       VARCHAR(200),
    IN _FileKey        VARCHAR(300),      -- statements/<ClubID>/<uuid>.<ext>, already stored
    IN _Sha            CHAR(64),
    IN _Bytes          INT UNSIGNED,
    IN _Iban           VARCHAR(34),       -- the account as the file names it (a CSV: the account picked)
    IN _StatementNo    VARCHAR(35),
    IN _SeqNo          INT UNSIGNED,
    IN _FromDate       DATE,
    IN _ToDate         DATE,
    IN _Opening        BIGINT,
    IN _Closing        BIGINT,
    IN _CreditCents    BIGINT UNSIGNED,
    IN _DebitCents     BIGINT UNSIGNED,
    IN _Skipped        INT UNSIGNED,
    IN _Lines          JSON,              -- statementRules.ts lineRows(): one object per booked EUR line
    IN _MappingColumns JSON,              -- a CSV whose mapping the treasurer confirmed: remembered; NULL = none
    IN _HeaderKey      CHAR(64),
    IN _Headers        JSON,
    IN _HeaderRow      SMALLINT UNSIGNED
)
MyProc:BEGIN
    -- IMPORT A BANK STATEMENT (PLAN §4.5 steps 1, 2 and 6, §5.12; task 14): THE TREASURER OR THE
    -- PRESIDENT; the API parsed the file (camt053.ts / statementCsv.ts: in memory, with limits, no
    -- entities, never rendered), found our references in it (statementRules.ts) and stored it. ONE
    -- TRANSACTION: the statement, its lines -- A LINE THE ACCOUNT ALREADY HAS IS NOT ADDED AGAIN
    -- (UK_BankTransactions_Line: the bank's reference or the hash) -- and EVERY NEW INCOMING LINE
    -- MATCHED (BankLineMatch: exact = a payment at once, no click; else suggested / unmatched); an
    -- outgoing line is kept for task 22. A CSV's confirmed mapping is remembered for the next file.
    -- THE SAME FILE AGAIN (its SHA-256) adds nothing and answers the statement it made (Known 1).
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117632 not an active account of the club
    --        | 117633 the file's account is not that one | 117651 no line | 117010.
    -- Sets: statement { StatementID, ClubID, Known, LinesInFile, LinesNew, LinesKnown, LinesSkipped,
    --        Matched, Suggested, Unmatched, Outgoing, MatchedCents }, watchers { UserID, MemberID }
    --        (who sees the paid members' fees: the socket's "Plaćeno").
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myiban VARCHAR(34) DEFAULT NULL;
    DECLARE mybank VARCHAR(100) DEFAULT '';
    DECLARE mystatement, mymapping, myline, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mynew, myinfile INT UNSIGNED DEFAULT 0;
    DECLARE mylinestatus VARCHAR(12) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT t.`TransactionID` FROM `BankTransactions` t WHERE t.`StatementID` = mystatement ORDER BY t.`TransactionID`;
    DECLARE mymembers CURSOR FOR
        SELECT DISTINCT p.`MemberID` FROM `BankTransactions` t INNER JOIN `Payments` p ON p.`TransactionID` = t.`TransactionID` AND p.`Status` = 'active'
        WHERE t.`StatementID` = mystatement AND t.`Status` = 'matched' AND p.`MemberID` IS NOT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubStatementImport: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    SELECT b.`Iban`, b.`BankName` INTO myiban, mybank FROM `ClubBankAccounts` b
        WHERE b.`BankAccountID` = _BankAccountID AND b.`ClubID` = _ClubID AND b.`Active` = 1 LIMIT 1;
    IF myiban IS NULL THEN
        SELECT 117632 AS exit_code; LEAVE MyProc;
    END IF;
    IF REPLACE(UPPER(myiban), ' ', '') <> REPLACE(UPPER(IFNULL(_Iban, '')), ' ', '') THEN
        SELECT 117633 AS exit_code; LEAVE MyProc;
    END IF;
    -- the same file again: nothing is added
    SET mystatement = IFNULL((SELECT s.`StatementID` FROM `BankStatements` s WHERE s.`ClubID` = _ClubID AND s.`FileSha256` = _Sha LIMIT 1), 0);
    IF mystatement > 0 THEN
        SELECT 'statement' AS _set, s.`StatementID`, s.`ClubID`, 1 AS `Known`, s.`LinesInFile`, 0 AS `LinesNew`, s.`LinesInFile` AS `LinesKnown`, s.`LinesSkipped`,
            0 AS `Matched`, 0 AS `Suggested`, 0 AS `Unmatched`, 0 AS `Outgoing`, 0 AS `MatchedCents`
            FROM `BankStatements` s WHERE s.`StatementID` = mystatement;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    SET myinfile = IFNULL(JSON_LENGTH(_Lines), 0);
    IF myinfile = 0 THEN
        SELECT 117651 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SET mydone = 0;

    START TRANSACTION;
    IF _MappingColumns IS NOT NULL AND IFNULL(_HeaderKey, '') <> '' THEN
        INSERT INTO `CsvMappings` (`ClubID`, `BankName`, `HeaderKey`, `Headers`, `Columns`, `HeaderRow`, `UpdatedByUserID`, `UpdatedByName`)
            VALUES (_ClubID, IFNULL(mybank, ''), _HeaderKey, _Headers, _MappingColumns, IFNULL(_HeaderRow, 0), _UserID, IFNULL(mybyname, ''))
            ON DUPLICATE KEY UPDATE `BankName` = IFNULL(mybank, ''), `Headers` = _Headers, `Columns` = _MappingColumns, `HeaderRow` = IFNULL(_HeaderRow, 0),
                `UpdatedByUserID` = _UserID, `UpdatedByName` = IFNULL(mybyname, '');
        SET mymapping = IFNULL((SELECT k.`MappingID` FROM `CsvMappings` k WHERE k.`ClubID` = _ClubID AND k.`HeaderKey` = _HeaderKey LIMIT 1), 0);
    END IF;
    INSERT INTO `BankStatements` (`ClubID`, `BankAccountID`, `Format`, `FileName`, `FileS3Key`, `FileSha256`, `FileBytes`, `Iban`, `StatementNo`, `SeqNo`,
            `FromDate`, `ToDate`, `OpeningCents`, `ClosingCents`, `CreditCents`, `DebitCents`, `LinesInFile`, `LinesSkipped`, `MappingID`,
            `ImportedByUserID`, `ImportedByName`)
        VALUES (_ClubID, _BankAccountID, IF(_Format = 'csv', 'csv', 'camt053'), LEFT(IFNULL(_FileName, ''), 200), IFNULL(_FileKey, ''), _Sha, IFNULL(_Bytes, 0),
            myiban, LEFT(IFNULL(_StatementNo, ''), 35), _SeqNo, _FromDate, _ToDate, _Opening, _Closing, IFNULL(_CreditCents, 0), IFNULL(_DebitCents, 0),
            myinfile, IFNULL(_Skipped, 0), NULLIF(mymapping, 0), _UserID, IFNULL(mybyname, ''));
    SET mystatement = LAST_INSERT_ID();
    INSERT IGNORE INTO `BankTransactions` (`ClubID`, `StatementID`, `BankAccountID`, `LineKey`, `BankRef`, `BookingDate`, `ValueDate`, `Direction`, `AmountCents`,
            `PartyName`, `PartyIban`, `PartyIbanHash`, `PartyNameKey`, `Model`, `Reference`, `Description`,
            `RefFound`, `RefSource`, `RefValid`, `RefMemberNo`, `RefPeriod`, `RefPlanNo`, `RefFamilyNo`, `Status`)
        SELECT _ClubID, mystatement, _BankAccountID, j.`k`, IFNULL(j.`r`, ''), j.`d`, j.`v`, IF(j.`io` = 'out', 'out', 'in'), j.`a`,
            LEFT(IFNULL(j.`pn`, ''), 140), LEFT(IFNULL(j.`pi`, ''), 34), NULLIF(j.`ph`, ''), LEFT(IFNULL(j.`pk`, ''), 140), LEFT(IFNULL(j.`m`, ''), 4),
            LEFT(IFNULL(j.`rf`, ''), 35), LEFT(IFNULL(j.`ds`, ''), 500),
            LEFT(IFNULL(j.`f`, ''), 30), IF(j.`fs` IN ('structured', 'description'), j.`fs`, ''), IF(IFNULL(j.`fv`, 0) = 1, 1, 0), j.`fm`, IFNULL(j.`fp`, ''), j.`fl`, j.`ff`,
            IF(j.`io` = 'out', 'outgoing', 'unmatched')
        FROM JSON_TABLE(_Lines, '$[*]' COLUMNS (
            `k`  VARCHAR(80)  PATH '$.k',
            `r`  VARCHAR(64)  PATH '$.r',
            `d`  DATE         PATH '$.d',
            `v`  DATE         PATH '$.v' NULL ON EMPTY NULL ON ERROR,
            `io` VARCHAR(3)   PATH '$.io',
            `a`  INT UNSIGNED PATH '$.a',
            `pn` VARCHAR(140) PATH '$.pn',
            `pi` VARCHAR(34)  PATH '$.pi',
            `ph` VARCHAR(64)  PATH '$.ph',
            `pk` VARCHAR(140) PATH '$.pk',
            `m`  VARCHAR(4)   PATH '$.m',
            `rf` VARCHAR(35)  PATH '$.rf',
            `ds` VARCHAR(500) PATH '$.ds',
            `f`  VARCHAR(30)  PATH '$.f',
            `fs` VARCHAR(12)  PATH '$.fs',
            `fv` TINYINT      PATH '$.fv',
            `fm` INT UNSIGNED PATH '$.fm' NULL ON EMPTY NULL ON ERROR,
            `fp` CHAR(6)      PATH '$.fp',
            `fl` SMALLINT UNSIGNED PATH '$.fl' NULL ON EMPTY NULL ON ERROR,
            `ff` INT UNSIGNED PATH '$.ff' NULL ON EMPTY NULL ON ERROR)) j
        WHERE j.`k` IS NOT NULL AND j.`d` IS NOT NULL AND IFNULL(j.`a`, 0) > 0;
    SET mynew = ROW_COUNT();
    UPDATE `BankStatements` SET `LinesNew` = mynew, `LinesKnown` = IF(myinfile > mynew, myinfile - mynew, 0) WHERE `StatementID` = mystatement;
    -- every new incoming line, matched in the file's order (the second of two equal payments finds the
    -- charge already paid by the first)
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myline;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `BankLineMatch`(myline, _UserID, IFNULL(mybyname, ''), mylinestatus);
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    COMMIT;

    SELECT 'statement' AS _set, s.`StatementID`, s.`ClubID`, 0 AS `Known`, s.`LinesInFile`, s.`LinesNew`, s.`LinesKnown`, s.`LinesSkipped`,
        CAST(SUM(t.`Status` = 'matched') AS UNSIGNED) AS `Matched`, CAST(SUM(t.`Status` = 'suggested') AS UNSIGNED) AS `Suggested`,
        CAST(SUM(t.`Status` = 'unmatched') AS UNSIGNED) AS `Unmatched`, CAST(SUM(t.`Status` = 'outgoing') AS UNSIGNED) AS `Outgoing`,
        CAST(IFNULL(SUM(IF(t.`Status` = 'matched', t.`AmountCents`, 0)), 0) AS UNSIGNED) AS `MatchedCents`
        FROM `BankStatements` s LEFT JOIN `BankTransactions` t ON t.`StatementID` = s.`StatementID`
        WHERE s.`StatementID` = mystatement GROUP BY s.`StatementID`;
    -- who sees the paid members' fees
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    SET mydone = 0;
    OPEN mymembers;
    wloop: LOOP
        FETCH mymembers INTO mymember;
        IF mydone = 1 THEN
            LEAVE wloop;
        END IF;
        CALL `MemberFeeWatchersFill`(mymember);
        SET mydone = 0;
    END LOOP;
    CLOSE mymembers;
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
