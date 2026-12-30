USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteFileAdd`;
DELIMITER $$
CREATE PROCEDURE `VoteFileAdd`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED,
    IN _Files  JSON,                 -- [{ k: S3 key, n: name, m: MIME type, s: bytes, h: SHA-256 hex }] (votes.controller stored them)
    IN _Apply  TINYINT UNSIGNED      -- 0 = ONLY ASK (before the files are stored), 1 = add them
)
MyProc:BEGIN
    -- ATTACHMENTS TO A CALLED VOTE (task 81; PLAN §4.26 step 1): the president or the secretary (VoteBoardAccess: any other caller
    -- 118231, the treasurer 118226), ClubWriteCheck, a vote with ballots (118263), not cancelled (118265), ONLY BEFORE IT OPENS
    -- (118257), at most 10 files a vote (118264). _Apply 0 answers that and writes nothing (the API asks before it stores a file);
    -- _Apply 1, the vote's row locked and the start checked again: each file a VoteFiles row and a `file_added` event of the chain
    -- (its name, size and SHA-256). The opening hashes their fingerprints with the texts. Never removed.
    -- Sets: _Apply 0 check { ClubID, Files }; _Apply 1 files [{ FileID, FileName, MimeType, SizeBytes, Sha256, AddedAt }] and
    --       vote { VoteID, ClubID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub, mylock, myseq, myfile INT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE mystarts, myends DATETIME DEFAULT NULL;
    DECLARE myhave, mynew, myi INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mypayload MEDIUMTEXT DEFAULT NULL;
    DECLARE mymode VARCHAR(10) DEFAULT 'vote';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerrno = MYSQL_ERRNO;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VoteFileAdd: error ', IFNULL(@myerrno, 0)));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID`, v.`Status`, v.`StartsAt`, v.`EndsAt`, v.`Mode` INTO myclub, mystate, mystarts, myends, mymode FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub = 0 OR mycode <> 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    -- task 82: a session (its agenda's papers) takes files too, until it opens; a round never (its item's are the session's)
    IF (myends IS NULL AND mymode <> 'session') OR mymode = 'round' THEN
        SELECT 118263 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystate = 'cancelled' THEN
        SELECT 118265 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystarts <= UTC_TIMESTAMP() THEN
        SELECT 118257 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myhave FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID;
    SET mynew = IF(_Files IS NOT NULL AND JSON_TYPE(_Files) = 'ARRAY', JSON_LENGTH(_Files), 0);
    IF myhave + mynew > 10 THEN
        SELECT 118264 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 0 THEN
        SELECT 'check' AS _set, myclub AS `ClubID`, myhave AS `Files`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP() AND v.`OpenedAt` IS NULL) THEN
        ROLLBACK;
        SELECT 118257 AS exit_code; LEAVE MyProc;
    END IF;
    SET myi = 0;
    WHILE myi < mynew DO
        INSERT INTO `VoteFiles` (`VoteID`, `S3Key`, `FileName`, `MimeType`, `SizeBytes`, `Sha256`, `AddedByUserID`, `AddedByName`, `AddedAt`)
            VALUES (_VoteID, JSON_UNQUOTE(JSON_EXTRACT(_Files, CONCAT('$[', myi, '].k'))),
                    LEFT(IFNULL(JSON_UNQUOTE(JSON_EXTRACT(_Files, CONCAT('$[', myi, '].n'))), ''), 160),
                    LEFT(IFNULL(JSON_UNQUOTE(JSON_EXTRACT(_Files, CONCAT('$[', myi, '].m'))), 'application/octet-stream'), 80),
                    IFNULL(CAST(JSON_UNQUOTE(JSON_EXTRACT(_Files, CONCAT('$[', myi, '].s'))) AS UNSIGNED), 0),
                    LOWER(JSON_UNQUOTE(JSON_EXTRACT(_Files, CONCAT('$[', myi, '].h')))), _UserID, IFNULL(myname, ''), UTC_TIMESTAMP());
        SET myfile = LAST_INSERT_ID();
        SELECT CAST(JSON_OBJECT('FileID', f.`FileID`, 'FileName', f.`FileName`, 'SizeBytes', f.`SizeBytes`, 'Sha256', f.`Sha256`) AS CHAR CHARACTER SET utf8mb4)
            INTO mypayload FROM `VoteFiles` f WHERE f.`FileID` = myfile;
        CALL `VoteChainAdd`(_VoteID, 'file_added', mypayload, myseq, myhash);
        SET myi = myi + 1;
    END WHILE;
    COMMIT;
    SELECT 'files' AS _set, f.`FileID`, f.`FileName`, f.`MimeType`, f.`SizeBytes`, f.`Sha256`, DATE_FORMAT(f.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`
        FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID ORDER BY f.`FileID`;
    SELECT 'vote' AS _set, _VoteID AS `VoteID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
