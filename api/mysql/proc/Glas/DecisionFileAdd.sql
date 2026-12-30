USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DecisionFileAdd`;
DELIMITER $$
CREATE PROCEDURE `DecisionFileAdd`(
    IN _UserID     INT UNSIGNED,
    IN _DecisionID INT UNSIGNED,
    IN _Files      JSON,             -- [{ Key, Name, Mime, Size }] already stored by the API; [] with _Apply 0
    IN _Apply      TINYINT UNSIGNED  -- 0 = THE CHECK (asked before a byte is stored), 1 = ADD
)
MyProc:BEGIN
    -- ADD A SCAN TO A DECISION ALREADY IN THE REGISTER (task 24: the minutes are signed after the session). APPEND-ONLY: a file is
    -- added, never removed or replaced, and the decision itself does not change. The president or the secretary (117976; no
    -- such decision / not theirs to see: 117977), the status guard, at most 10 files in all (117985).
    -- Sets: files { DecisionID, ClubID, Files, Added }.
    DECLARE myclub, myhave, myn INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('DecisionFileAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117989 AS exit_code;
    END;
    SELECT d.`ClubID` INTO myclub FROM `Decisions` d WHERE d.`DecisionID` = _DecisionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117977 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `DecisionAccess`(_UserID, myclub, mycode, myboard, myenter, myrole);
    IF mycode <> 0 OR myboard = 0 THEN
        SELECT 117977 AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 117976 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'decisions', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myhave FROM `DecisionFiles` f WHERE f.`DecisionID` = _DecisionID;
    SET myn = IFNULL(JSON_LENGTH(_Files), 0);
    IF myhave + GREATEST(myn, 1) > 10 THEN
        SELECT 117985 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 1 THEN
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
        START TRANSACTION;
        INSERT INTO `DecisionFiles` (`DecisionID`, `S3Key`, `FileName`, `MimeType`, `SizeBytes`, `AddedByUserID`, `AddedByName`, `AddedAt`)
            SELECT _DecisionID, j.`k`, LEFT(IFNULL(j.`n`, ''), 160), LEFT(IFNULL(j.`m`, 'application/octet-stream'), 80), IFNULL(j.`s`, 0),
                   _UserID, IFNULL(myname, ''), UTC_TIMESTAMP()
            FROM JSON_TABLE(IFNULL(_Files, JSON_ARRAY()), '$[*]' COLUMNS (`ord` FOR ORDINALITY, `k` VARCHAR(255) PATH '$.Key',
                            `n` VARCHAR(160) PATH '$.Name', `m` VARCHAR(80) PATH '$.Mime', `s` INT UNSIGNED PATH '$.Size')) j
            WHERE IFNULL(j.`k`, '') <> ''
            ORDER BY j.`ord`;
        COMMIT;
    END IF;
    SELECT 'files' AS _set, _DecisionID AS `DecisionID`, myclub AS `ClubID`,
           (SELECT COUNT(*) FROM `DecisionFiles` f WHERE f.`DecisionID` = _DecisionID) AS `Files`,
           IF(IFNULL(_Apply, 0) = 1, myn, 0) AS `Added`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
