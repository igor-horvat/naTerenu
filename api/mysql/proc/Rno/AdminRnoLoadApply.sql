USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminRnoLoadApply`;
DELIMITER $$
CREATE PROCEDURE `AdminRnoLoadApply`(
    IN _AdminUserID INT UNSIGNED,
    IN _Token       CHAR(36)
)
MyProc:BEGIN
    -- OUR ADMIN applies a staged RNO file after its dry run (AdminRnoLoadDiff): new rows are
    -- added, changed rows overwritten, rows the file does not carry are MARKED gone (kept, so a
    -- club that asked earlier still shows what the register said). One transaction. The staged
    -- rows go; the load stays as the record of "the last load". Users.Role = 0; audited by the API.
    -- Codes: 115203 | 117031 no such staged load (applied already, or older than a day) |
    --        117030 no usable row | 117010 rolled back.
    -- Sets: load { LoadID, FileName, RowsTotal, RowsBad, RowsNew, RowsChanged, RowsGone, RowsSame, AppliedAt }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myload INT UNSIGNED DEFAULT NULL;
    DECLARE mytotal, mynew, mychanged, mygone INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminRnoLoadApply: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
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
    START TRANSACTION;
    -- changed (or back after being gone): overwrite
    UPDATE `RnoRegistry` r INNER JOIN `RnoStaging` s ON s.`Oib` = r.`Oib` AND s.`LoadID` = myload
        SET r.`RnoNumber` = s.`RnoNumber`, r.`Name` = s.`Name`, r.`Address` = s.`Address`, r.`PostalCode` = s.`PostalCode`,
            r.`City` = s.`City`, r.`LegalForm` = s.`LegalForm`, r.`Status` = 'listed', r.`GoneAt` = NULL,
            r.`LoadID` = myload, r.`LoadedAt` = NOW()
        WHERE r.`Status` = 'gone'
           OR r.`RnoNumber` COLLATE utf8mb4_bin <> s.`RnoNumber` OR r.`Name` COLLATE utf8mb4_bin <> s.`Name`
           OR r.`Address` COLLATE utf8mb4_bin <> s.`Address` OR r.`PostalCode` COLLATE utf8mb4_bin <> s.`PostalCode`
           OR r.`City` COLLATE utf8mb4_bin <> s.`City` OR r.`LegalForm` COLLATE utf8mb4_bin <> s.`LegalForm`;
    SET mychanged = ROW_COUNT();
    -- new
    INSERT INTO `RnoRegistry` (`Oib`, `RnoNumber`, `Name`, `Address`, `PostalCode`, `City`, `LegalForm`, `Status`, `LoadID`, `LoadedAt`)
        SELECT s.`Oib`, s.`RnoNumber`, s.`Name`, s.`Address`, s.`PostalCode`, s.`City`, s.`LegalForm`, 'listed', myload, NOW()
        FROM `RnoStaging` s LEFT JOIN `RnoRegistry` r ON r.`Oib` = s.`Oib`
        WHERE s.`LoadID` = myload AND r.`Oib` IS NULL;
    SET mynew = ROW_COUNT();
    -- gone: marked, never deleted
    UPDATE `RnoRegistry` r SET r.`Status` = 'gone', r.`GoneAt` = NOW()
        WHERE r.`Status` = 'listed' AND NOT EXISTS (SELECT 1 FROM `RnoStaging` s WHERE s.`LoadID` = myload AND s.`Oib` = r.`Oib`);
    SET mygone = ROW_COUNT();
    UPDATE `RnoLoads` SET `Status` = 'applied', `AppliedAt` = NOW(), `RowsTotal` = mytotal, `RowsNew` = mynew,
            `RowsChanged` = mychanged, `RowsGone` = mygone, `RowsSame` = mytotal - mynew - mychanged
        WHERE `LoadID` = myload;
    DELETE FROM `RnoStaging` WHERE `LoadID` = myload;
    COMMIT;
    SELECT 'load' AS _set, l.`LoadID`, l.`FileName`, l.`RowsTotal`, l.`RowsBad`, l.`RowsNew`, l.`RowsChanged`, l.`RowsGone`,
        l.`RowsSame`, l.`AppliedAt`
        FROM `RnoLoads` l WHERE l.`LoadID` = myload;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
