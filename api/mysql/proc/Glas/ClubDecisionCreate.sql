USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDecisionCreate`;
DELIMITER $$
CREATE PROCEDURE `ClubDecisionCreate`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Body        VARCHAR(10),      -- assembly | board | president
    IN _SessionDate DATE,             -- the day it was made: its YEAR is the register's year
    IN _Session     VARCHAR(120),     -- "3. sjednica Upravnog odbora" ('' allowed)
    IN _Title       VARCHAR(200),     -- the API checked 3..200 characters, one line
    IN _Text        TEXT,             -- 1..20000 characters
    IN _Visibility  VARCHAR(10),      -- board | members
    IN _PollID      INT UNSIGNED,     -- 0 = none; else a poll of this club that advised it
    IN _ReplacesID  INT UNSIGNED,     -- 0 = none; else the decision of this club it corrects or repeals
    IN _ReplaceKind VARCHAR(12),      -- '' | correction | repeal (with _ReplacesID, and only with it)
    IN _Files       JSON,             -- [{ Key, Name, Mime, Size }] already stored by the API (decisions/<ClubID>/…)
    IN _Apply       TINYINT UNSIGNED  -- 0 = THE CHECK (everything but the number; writes nothing), 1 = ENTER IT
)
MyProc:BEGIN
    -- ENTER A DECISION INTO THE REGISTER (knjiga odluka; PLAN §4.15 "The register of decisions" steps 1-2; task 24). The president or
    -- the secretary (DecisionAccess: 117001 no standing, 117976 not theirs), the status guard (ClubWriteCheck; setup is fine:
    -- nothing is sent). Checked: the day (not in the future in Zagreb, not more than 30 years back: 117983), the poll (one of this
    -- club: 117982), the decision it replaces (of this club: 117980; not already replaced -- the next correction names the newest:
    -- 117981; a kind with it and only with it: 117988), at most 10 files (117985).
    --   _Apply 0: 'check' { Year, NextNumber, Label } -- what it WOULD get now (not reserved); the API asks it BEFORE storing a file.
    --   _Apply 1: ONE TRANSACTION -- the replaced decision's row locked (FOR UPDATE) and checked again, THE NUMBER from
    --             DecisionNumberNext (the locked counter of the club and year: no gaps), the row, its files. NEVER EDITED AFTER THIS:
    --             no proc updates or deletes a Decisions row (glas.spec.ts); the old one "zamijenjena odlukom N/YYYY" is read from
    --             this row's ReplacesDecisionID.
    -- Sets: decision { DecisionID, ClubID, Year, Number, Label, Visibility, ReplacesDecisionID, ReplacesLabel, ReplaceKind }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mytoday DATE DEFAULT IFNULL(DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')), CURDATE());
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myno, myid, myold, myoldclub, mynext INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myerr TEXT DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubDecisionCreate: ', IFNULL(myerr, '')), 100));
        -- the one replacement per decision, raced: the UNIQUE key answered
        SELECT IF(IFNULL(myerr, '') LIKE '%UK_Decisions_Replaces%', 117981, 117989) AS exit_code;
    END;
    CALL `DecisionAccess`(_UserID, _ClubID, mycode, myboard, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 117976 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'decisions', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Body, '') NOT IN ('assembly', 'board', 'president') OR IFNULL(_Visibility, '') NOT IN ('board', 'members')
       OR CHAR_LENGTH(TRIM(IFNULL(_Title, ''))) < 3 OR CHAR_LENGTH(IFNULL(_Text, '')) < 1 THEN
        SELECT 117984 AS exit_code; LEAVE MyProc;
    END IF;
    IF _SessionDate IS NULL OR _SessionDate > mytoday OR _SessionDate < mytoday - INTERVAL 30 YEAR THEN
        SELECT 117983 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_PollID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `Polls` p WHERE p.`PollID` = _PollID AND p.`ClubID` = _ClubID) THEN
        SELECT 117982 AS exit_code; LEAVE MyProc;
    END IF;
    IF (IFNULL(_ReplacesID, 0) > 0) <> (IFNULL(_ReplaceKind, '') IN ('correction', 'repeal'))
       OR IFNULL(_ReplaceKind, '') NOT IN ('', 'correction', 'repeal') THEN
        SELECT 117988 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ReplacesID, 0) > 0 THEN
        IF NOT EXISTS (SELECT 1 FROM `Decisions` d WHERE d.`DecisionID` = _ReplacesID AND d.`ClubID` = _ClubID) THEN
            SELECT 117980 AS exit_code; LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `Decisions` d WHERE d.`ReplacesDecisionID` = _ReplacesID) THEN
            SELECT 117981 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF IFNULL(JSON_LENGTH(_Files), 0) > 10 THEN
        SELECT 117985 AS exit_code; LEAVE MyProc;
    END IF;
    SET myyear = YEAR(_SessionDate);
    IF IFNULL(_Apply, 0) = 0 THEN
        SELECT IFNULL(MAX(c.`LastNumber`), 0) + 1 INTO mynext FROM `DecisionCounters` c WHERE c.`ClubID` = _ClubID AND c.`Year` = myyear;
        SELECT 'check' AS _set, myyear AS `Year`, mynext AS `NextNumber`, CONCAT(mynext, '/', myyear) AS `Label`;
        SELECT 0 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF IFNULL(_ReplacesID, 0) > 0 THEN
        -- the old row locked: a second correction of the same decision waits here, then finds this one
        SELECT d.`DecisionID`, d.`ClubID` INTO myold, myoldclub FROM `Decisions` d WHERE d.`DecisionID` = _ReplacesID FOR UPDATE;
        IF myold = 0 OR myoldclub <> _ClubID THEN
            ROLLBACK; SELECT 117980 AS exit_code; LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `Decisions` d WHERE d.`ReplacesDecisionID` = _ReplacesID) THEN
            ROLLBACK; SELECT 117981 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `DecisionNumberNext`(_ClubID, myyear, myno);
    IF myno = 0 THEN
        ROLLBACK; SELECT 117989 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `Decisions` (`ClubID`, `Year`, `Number`, `Body`, `SessionDate`, `Session`, `Title`, `Text`, `Visibility`, `PollID`,
                             `ReplacesDecisionID`, `ReplaceKind`, `EnteredByUserID`, `EnteredByName`, `EnteredByRole`, `EnteredAt`)
        VALUES (_ClubID, myyear, myno, _Body, _SessionDate, TRIM(IFNULL(_Session, '')), TRIM(_Title), _Text, _Visibility,
                NULLIF(IFNULL(_PollID, 0), 0), NULLIF(IFNULL(_ReplacesID, 0), 0), IFNULL(_ReplaceKind, ''), _UserID, IFNULL(myname, ''),
                myrole, UTC_TIMESTAMP());
    SET myid = LAST_INSERT_ID();
    INSERT INTO `DecisionFiles` (`DecisionID`, `S3Key`, `FileName`, `MimeType`, `SizeBytes`, `AddedByUserID`, `AddedByName`, `AddedAt`)
        SELECT myid, j.`k`, LEFT(IFNULL(j.`n`, ''), 160), LEFT(IFNULL(j.`m`, 'application/octet-stream'), 80), IFNULL(j.`s`, 0),
               _UserID, IFNULL(myname, ''), UTC_TIMESTAMP()
        FROM JSON_TABLE(IFNULL(_Files, JSON_ARRAY()), '$[*]' COLUMNS (`ord` FOR ORDINALITY, `k` VARCHAR(255) PATH '$.Key',
                        `n` VARCHAR(160) PATH '$.Name', `m` VARCHAR(80) PATH '$.Mime', `s` INT UNSIGNED PATH '$.Size')) j
        WHERE IFNULL(j.`k`, '') <> ''
        ORDER BY j.`ord`;
    COMMIT;
    SELECT 'decision' AS _set, d.`DecisionID`, d.`ClubID`, d.`Year`, d.`Number`, CONCAT(d.`Number`, '/', d.`Year`) AS `Label`, d.`Visibility`,
           d.`ReplacesDecisionID`, IFNULL((SELECT CONCAT(o.`Number`, '/', o.`Year`) FROM `Decisions` o WHERE o.`DecisionID` = d.`ReplacesDecisionID`), '') AS `ReplacesLabel`,
           d.`ReplaceKind`, (SELECT COUNT(*) FROM `DecisionFiles` f WHERE f.`DecisionID` = d.`DecisionID`) AS `Files`
        FROM `Decisions` d WHERE d.`DecisionID` = myid;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
