USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberClaimCodesSet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberClaimCodesSet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Codes  JSON,                -- [{ MemberID, Hash }]: the API made a code per member and hands over ONLY ITS KEYED HASH
    IN _Days   INT UNSIGNED         -- how long a code lives
)
MyProc:BEGIN
    -- CLAIM CODES FOR THE PRINTED LETTERS (PLAN §3.2 step 2; task 10): the president or the
    -- secretary. Each member of the list that is this club's and has not left gets a NEW personal
    -- code -- only its keyed hash and the expiry are stored; THE OLD CODE DIES. The API made the
    -- codes and draws them (with their QR, /p/<code>) into the letters' PDF, the only place a code
    -- is ever readable. Codes may be made in setup (the board prepares the letters); a claim works
    -- only once the club is active.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117554 | 117010.
    -- Sets: club { ShortName, LegalName, Address, PostalCode, City, Status },
    --       letters [{ MemberID, MemberNo, Name, Surname, Groups, ContactName, ExpiresAt }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mydays INT UNSIGNED DEFAULT LEAST(GREATEST(IFNULL(_Days, 90), 1), 365);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberClaimCodesSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Codes IS NULL OR JSON_TYPE(_Codes) <> 'ARRAY' OR JSON_LENGTH(_Codes) = 0 OR JSON_LENGTH(_Codes) > 500 THEN
        SELECT 117554 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpClaimCodes`;
    CREATE TEMPORARY TABLE `tmpClaimCodes` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY, `Hash` CHAR(64) NOT NULL) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpClaimCodes` (`MemberID`, `Hash`)
        SELECT j.`MemberID`, j.`Hash` FROM JSON_TABLE(_Codes, '$[*]' COLUMNS (`MemberID` INT UNSIGNED PATH '$.MemberID', `Hash` CHAR(64) PATH '$.Hash')) j
        INNER JOIN `ClubMembers` m ON m.`MemberID` = j.`MemberID` AND m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL
        WHERE j.`Hash` REGEXP '^[0-9a-f]{64}$';
    START TRANSACTION;
    UPDATE `ClubMembers` m INNER JOIN `tmpClaimCodes` t ON t.`MemberID` = m.`MemberID`
        SET m.`ClaimCodeHash` = t.`Hash`, m.`ClaimCodeAt` = NOW(), m.`ClaimCodeExpiresAt` = NOW() + INTERVAL mydays DAY;
    COMMIT;
    SELECT 'club' AS _set, c.`ShortName`, c.`LegalName`, c.`Address`, c.`PostalCode`, c.`City`, c.`Status` FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'letters' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`ClaimCodeExpiresAt` AS `ExpiresAt`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
        IFNULL((SELECT k.`Name` FROM `MemberContacts` k WHERE k.`MemberID` = m.`MemberID` AND k.`Name` <> '' ORDER BY k.`Ord`, k.`ContactID` LIMIT 1), '') AS `ContactName`
        FROM `tmpClaimCodes` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    DROP TEMPORARY TABLE IF EXISTS `tmpClaimCodes`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
