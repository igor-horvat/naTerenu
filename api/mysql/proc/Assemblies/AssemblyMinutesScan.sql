USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyMinutesScan`;
DELIMITER $$
CREATE PROCEDURE `AssemblyMinutesScan`(
    IN _UserID   INT UNSIGNED,
    IN _VoteID   INT UNSIGNED,          -- the session
    IN _S3Key    VARCHAR(255),
    IN _FileName VARCHAR(160),
    IN _MimeType VARCHAR(80),
    IN _Size     INT UNSIGNED,
    IN _Sha256   CHAR(64),
    IN _Apply    TINYINT UNSIGNED       -- 0 = ONLY ASK (before the file is stored), 1 = keep it
)
MyProc:BEGIN
    -- THE SIGNED MINUTES' SCAN (task 82; PLAN §4.27 step 6): printed from the app's PDF, signed by hand by the chair, the recorder and
    -- the verifiers, scanned and kept. The desk (118266), ClubWriteCheck, the text saved and not locked (118289). A new scan replaces
    -- the one before until the lock. _Apply 0 answers and writes nothing (the API asks before it stores the file).
    -- Sets: _Apply 0 check { ClubID }; _Apply 1 minutes { VoteID, ScanFileName, ScanSha256 }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mysaved, mylocked DATETIME DEFAULT NULL;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyMinutesScan: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mydesk = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`SavedAt`, m.`LockedAt` INTO mysaved, mylocked FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    IF mysaved IS NULL OR mylocked IS NOT NULL THEN
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 0 THEN
        SELECT 'check' AS _set, myclub AS `ClubID`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_S3Key, '') = '' OR IFNULL(_Sha256, '') NOT REGEXP '^[0-9a-fA-F]{64}$' THEN
        SELECT 118290 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF EXISTS (SELECT 1 FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID AND m.`LockedAt` IS NOT NULL) THEN
        ROLLBACK;
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `AssemblyMinutes` m SET m.`ScanS3Key` = _S3Key, m.`ScanFileName` = LEFT(IFNULL(_FileName, ''), 160),
                                   m.`ScanMimeType` = LEFT(IFNULL(_MimeType, 'application/octet-stream'), 80), m.`ScanSizeBytes` = IFNULL(_Size, 0),
                                   m.`ScanSha256` = LOWER(_Sha256), m.`ScanByUserID` = _UserID, m.`ScanByName` = IFNULL(myname, ''),
                                   m.`ScanAt` = UTC_TIMESTAMP()
        WHERE m.`VoteID` = _VoteID;
    COMMIT;
    SELECT 'minutes' AS _set, m.`VoteID`, m.`ScanFileName`, m.`ScanSha256`, myclub AS `ClubID` FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
