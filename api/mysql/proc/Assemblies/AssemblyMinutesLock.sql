USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyMinutesLock`;
DELIMITER $$
CREATE PROCEDURE `AssemblyMinutesLock`(
    IN _UserID  INT UNSIGNED,
    IN _VoteID  INT UNSIGNED,          -- the session
    IN _Filings JSON                   -- [{ Kind: minutes | statute | representatives, ItemID: n | null, Article, DueOn: 'YYYY-MM-DD' | null }]
)
MyProc:BEGIN
    -- THE MINUTES LOCKED (task 82; PLAN §4.27 steps 6-7): the president or the secretary (AssemblyAccess _Enter: 118266),
    -- ClubWriteCheck, the text saved and not locked (118289), THE SIGNED SCAN KEPT (118290). In one transaction: TextSha256, the
    -- chain's `minutes` event (the text's and the scan's SHA-256, the filings), LockedHash = that event's hash, and WHAT MUST GO TO
    -- THE COUNTY OFFICE (AssemblyFilings) as the API worked it out from the session's results (voteSession.ts filingsFor: the regular
    -- assembly's minutes, an adopted change of the statute, an election of the persons authorised to represent; Zakon o udrugama
    -- cl. 19(1) podst. 4, cl. 27). Each filing's item must be this session's (118293). The app sends nothing anywhere.
    -- From here nothing of the minutes changes. Sets: minutes { VoteID, TextSha256, ScanSha256, LockedAt, LockedHash }, filings.
    DECLARE myclub, myseq INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mysaved, mylocked DATETIME DEFAULT NULL;
    DECLARE myscan, mytexthash CHAR(64) DEFAULT '';
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mybad INT DEFAULT 0;
    DECLARE myfilings MEDIUMTEXT DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyMinutesLock: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmFilings`;
    CREATE TEMPORARY TABLE `tmpAsmFilings` (
        `Kind`    varchar(20) COLLATE utf8mb4_unicode_ci NULL,
        `ItemID`  int UNSIGNED NULL,
        `Article` varchar(60) COLLATE utf8mb4_unicode_ci NULL,
        `DueOn`   date NULL
    ) ENGINE=MEMORY;
    IF _Filings IS NOT NULL AND JSON_TYPE(_Filings) = 'ARRAY' THEN
        INSERT INTO `tmpAsmFilings` (`Kind`, `ItemID`, `Article`, `DueOn`)
            SELECT j.`K`, NULLIF(j.`I`, 0), LEFT(IFNULL(j.`A`, ''), 60), j.`D`
            FROM JSON_TABLE(_Filings, '$[*]' COLUMNS (`K` VARCHAR(20) PATH '$.Kind', `I` INT UNSIGNED PATH '$.ItemID',
                                                     `A` VARCHAR(60) PATH '$.Article', `D` DATE PATH '$.DueOn')) j;
    END IF;
    SELECT COUNT(*) INTO mybad FROM `tmpAsmFilings` t
        WHERE IFNULL(t.`Kind`, '') NOT IN ('minutes', 'statute', 'representatives')
           OR (t.`Kind` = 'minutes' AND t.`ItemID` IS NOT NULL)
           OR (t.`Kind` <> 'minutes' AND NOT EXISTS (SELECT 1 FROM `AssemblyItems` i WHERE i.`ItemID` = t.`ItemID` AND i.`VoteID` = _VoteID));
    IF mybad > 0 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpAsmFilings`;
        SELECT 118293 AS exit_code; LEAVE MyProc;
    END IF;
    SET SESSION group_concat_max_len = 16777216;
    SELECT GROUP_CONCAT(JSON_ARRAY(t.`Kind`, IFNULL(t.`ItemID`, 0), t.`Article`, IFNULL(DATE_FORMAT(t.`DueOn`, '%Y-%m-%d'), ''))
                        ORDER BY t.`Kind`, t.`ItemID` SEPARATOR ',')
        INTO myfilings FROM `tmpAsmFilings` t;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`VoteID` INTO myseq FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SET myseq = 0;
    SELECT m.`SavedAt`, m.`LockedAt`, m.`ScanSha256`, SHA2(CONVERT(m.`Text` USING utf8mb4), 256) INTO mysaved, mylocked, myscan, mytexthash
        FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID FOR UPDATE;
    IF mysaved IS NULL OR mylocked IS NOT NULL THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpAsmFilings`;
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(myscan, '') = '' THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpAsmFilings`;
        SELECT 118290 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteChainAdd`(_VoteID, 'minutes',
        CAST(JSON_OBJECT('TextSha256', mytexthash, 'ScanSha256', myscan,
                         'Filings', CAST(CONCAT('[', IFNULL(myfilings, ''), ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4),
        myseq, myhash);
    UPDATE `AssemblyMinutes` m SET m.`TextSha256` = mytexthash, m.`LockedByUserID` = _UserID, m.`LockedByName` = IFNULL(myname, ''),
                                   m.`LockedAt` = UTC_TIMESTAMP(), m.`LockedHash` = myhash
        WHERE m.`VoteID` = _VoteID;
    INSERT IGNORE INTO `AssemblyFilings` (`VoteID`, `Kind`, `ItemID`, `Article`, `DueOn`, `CreatedAt`)
        SELECT _VoteID, t.`Kind`, t.`ItemID`, t.`Article`, t.`DueOn`, UTC_TIMESTAMP() FROM `tmpAsmFilings` t;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmFilings`;
    SELECT 'minutes' AS _set, m.`VoteID`, m.`TextSha256`, m.`ScanSha256`, DATE_FORMAT(m.`LockedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `LockedAt`, m.`LockedHash`,
           myclub AS `ClubID`
        FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    SELECT 'filings' AS _set, f.`FilingID`, f.`Kind`, f.`ItemID`, f.`Article`, DATE_FORMAT(f.`DueOn`, '%Y-%m-%d') AS `DueOn`
        FROM `AssemblyFilings` f WHERE f.`VoteID` = _VoteID ORDER BY f.`FilingID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
