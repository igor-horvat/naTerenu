USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminRnoLoadDiff`;
DELIMITER $$
CREATE PROCEDURE `AdminRnoLoadDiff`(
    IN _AdminUserID INT UNSIGNED,
    IN _Token       CHAR(36)
)
MyProc:BEGIN
    -- THE DRY RUN's answer (PLAN §5.3): what applying this staged RNO file would do to our copy.
    --   new      an OIB we do not have
    --   changed  an OIB we have whose number, name, address or legal form differs (compared
    --            byte for byte: "Š" is not "S"), or that was marked gone and is back
    --   gone     an OIB we have as listed that the file does not carry (it will be MARKED gone,
    --            never deleted). A file that is only a part of the register shows here as a
    --            large number: that is what the dry run is for
    --   same     nothing to do
    -- The counts are kept on the load, so the apply shows what the dry run showed.
    -- Users.Role = 0 only. Changes nothing in RnoRegistry.
    -- Codes: 115203 | 117031 no such staged load | 117030 the file has no usable row.
    -- Sets: load { Token, FileName, RowsTotal, RowsBad, RowsNew, RowsChanged, RowsGone, RowsSame,
    --       Listed (rows we have now) }, sample (up to 10 each of new / changed / gone: Kind,
    --       Oib, Name, OldName).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myload INT UNSIGNED DEFAULT NULL;
    DECLARE mytotal, mynew, mychanged, mygone, mysame INT UNSIGNED DEFAULT 0;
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
    SELECT COUNT(*) INTO mytotal FROM `RnoStaging` s WHERE s.`LoadID` = myload;
    IF mytotal = 0 THEN
        SELECT 117030 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(SUM(r.`Oib` IS NULL), 0),
           IFNULL(SUM(r.`Oib` IS NOT NULL AND (r.`Status` = 'gone'
               OR r.`RnoNumber` COLLATE utf8mb4_bin <> s.`RnoNumber` OR r.`Name` COLLATE utf8mb4_bin <> s.`Name`
               OR r.`Address` COLLATE utf8mb4_bin <> s.`Address` OR r.`PostalCode` COLLATE utf8mb4_bin <> s.`PostalCode`
               OR r.`City` COLLATE utf8mb4_bin <> s.`City` OR r.`LegalForm` COLLATE utf8mb4_bin <> s.`LegalForm`)), 0)
        INTO mynew, mychanged
        FROM `RnoStaging` s LEFT JOIN `RnoRegistry` r ON r.`Oib` = s.`Oib`
        WHERE s.`LoadID` = myload;
    SET mysame = mytotal - mynew - mychanged;
    SELECT COUNT(*) INTO mygone FROM `RnoRegistry` r
        WHERE r.`Status` = 'listed' AND NOT EXISTS (SELECT 1 FROM `RnoStaging` s WHERE s.`LoadID` = myload AND s.`Oib` = r.`Oib`);
    UPDATE `RnoLoads` SET `RowsTotal` = mytotal, `RowsNew` = mynew, `RowsChanged` = mychanged, `RowsGone` = mygone, `RowsSame` = mysame
        WHERE `LoadID` = myload;
    SELECT 'load' AS _set, l.`Token`, l.`FileName`, l.`RowsTotal`, l.`RowsBad`, l.`RowsNew`, l.`RowsChanged`, l.`RowsGone`, l.`RowsSame`,
        (SELECT COUNT(*) FROM `RnoRegistry` r WHERE r.`Status` = 'listed') AS `Listed`
        FROM `RnoLoads` l WHERE l.`LoadID` = myload;
    (SELECT 'sample' AS _set, 'new' AS `Kind`, s.`Oib`, s.`Name`, NULL AS `OldName`
        FROM `RnoStaging` s LEFT JOIN `RnoRegistry` r ON r.`Oib` = s.`Oib`
        WHERE s.`LoadID` = myload AND r.`Oib` IS NULL ORDER BY s.`Name` LIMIT 10)
    UNION ALL
    (SELECT 'sample', 'changed', s.`Oib`, s.`Name`, r.`Name`
        FROM `RnoStaging` s INNER JOIN `RnoRegistry` r ON r.`Oib` = s.`Oib`
        WHERE s.`LoadID` = myload AND (r.`Status` = 'gone'
               OR r.`RnoNumber` COLLATE utf8mb4_bin <> s.`RnoNumber` OR r.`Name` COLLATE utf8mb4_bin <> s.`Name`
               OR r.`Address` COLLATE utf8mb4_bin <> s.`Address` OR r.`PostalCode` COLLATE utf8mb4_bin <> s.`PostalCode`
               OR r.`City` COLLATE utf8mb4_bin <> s.`City` OR r.`LegalForm` COLLATE utf8mb4_bin <> s.`LegalForm`)
        ORDER BY s.`Name` LIMIT 10)
    UNION ALL
    (SELECT 'sample', 'gone', r.`Oib`, r.`Name`, NULL
        FROM `RnoRegistry` r
        WHERE r.`Status` = 'listed' AND NOT EXISTS (SELECT 1 FROM `RnoStaging` s WHERE s.`LoadID` = myload AND s.`Oib` = r.`Oib`)
        ORDER BY r.`Name` LIMIT 10);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
