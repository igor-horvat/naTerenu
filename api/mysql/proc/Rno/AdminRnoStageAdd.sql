USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminRnoStageAdd`;
DELIMITER $$
CREATE PROCEDURE `AdminRnoStageAdd`(
    IN _AdminUserID INT UNSIGNED,
    IN _Token       CHAR(36),
    IN _Rows        JSON               -- [{ o: OIB, r: RNO number, n: name, a: address, p: postal code, c: city, f: legal form }]
)
MyProc:BEGIN
    -- One chunk of an RNO file's rows into the staged load (the API parses the CSV, checks every
    -- OIB's checksum and sends at most a few thousand rows a call). An OIB already staged in
    -- this load is overwritten. Users.Role = 0 only.
    -- Codes: 115203 | 117031 no such staged load of this admin.
    -- Sets: staged { Rows }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myload INT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT l.`LoadID` INTO myload FROM `RnoLoads` l
        WHERE l.`Token` = _Token AND l.`Status` = 'staged' AND l.`LoadedByUserID` = _AdminUserID LIMIT 1;
    IF myload IS NULL THEN
        SELECT 117031 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `RnoStaging` (`LoadID`, `Oib`, `RnoNumber`, `Name`, `Address`, `PostalCode`, `City`, `LegalForm`)
        SELECT myload, j.`o`, LEFT(IFNULL(j.`r`, ''), 20), LEFT(j.`n`, 200), LEFT(IFNULL(j.`a`, ''), 200),
               LEFT(IFNULL(j.`p`, ''), 10), LEFT(IFNULL(j.`c`, ''), 80), LEFT(IFNULL(j.`f`, ''), 60)
        FROM JSON_TABLE(_Rows, '$[*]' COLUMNS (
            `o` VARCHAR(11) PATH '$.o', `r` VARCHAR(40) PATH '$.r', `n` VARCHAR(400) PATH '$.n', `a` VARCHAR(400) PATH '$.a',
            `p` VARCHAR(20) PATH '$.p', `c` VARCHAR(160) PATH '$.c', `f` VARCHAR(120) PATH '$.f')) j
        WHERE j.`o` REGEXP '^[0-9]{11}$' AND IFNULL(j.`n`, '') <> ''
        ON DUPLICATE KEY UPDATE `RnoNumber` = VALUES(`RnoNumber`), `Name` = VALUES(`Name`), `Address` = VALUES(`Address`),
            `PostalCode` = VALUES(`PostalCode`), `City` = VALUES(`City`), `LegalForm` = VALUES(`LegalForm`);
    SELECT 'staged' AS _set, (SELECT COUNT(*) FROM `RnoStaging` s WHERE s.`LoadID` = myload) AS `Rows`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
