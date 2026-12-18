USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminRnoLoadStart`;
DELIMITER $$
CREATE PROCEDURE `AdminRnoLoadStart`(
    IN _AdminUserID INT UNSIGNED,
    IN _Token       CHAR(36),          -- a UUID the API makes
    IN _FileName    VARCHAR(200),
    IN _RowsBad     INT UNSIGNED       -- rows the API's parser refused (no OIB, checksum, no name, repeated)
)
MyProc:BEGIN
    -- OUR ADMIN starts the DRY RUN of an RNO file (PLAN §3.1 step 1, §5.3): a staged load whose
    -- rows AdminRnoStageAdd then writes in chunks. Staged loads nobody applied within a day go
    -- here (with their rows: the foreign key cascades). Users.Role = 0 only; audited by the API.
    -- Codes: 115203 not our admin.
    -- Sets: load { LoadID, Token }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    DELETE FROM `RnoLoads` WHERE `Status` = 'staged' AND `CreatedAt` < NOW() - INTERVAL 1 DAY;
    INSERT INTO `RnoLoads` (`Token`, `Status`, `FileName`, `RowsBad`, `LoadedByUserID`)
        VALUES (_Token, 'staged', LEFT(TRIM(IFNULL(_FileName, '')), 200), IFNULL(_RowsBad, 0), _AdminUserID);
    SELECT 'load' AS _set, LAST_INSERT_ID() AS `LoadID`, _Token AS `Token`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
