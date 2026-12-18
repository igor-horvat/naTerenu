USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminContractFileGet`;
DELIMITER $$
CREATE PROCEDURE `AdminContractFileGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ContractID  INT UNSIGNED
)
MyProc:BEGIN
    -- Where a contract's PDF is, for the API to stream: our admin only (Role 0; audited).
    -- Codes: 115203 | 117019 no such contract | 117017 it has no file.
    -- Sets: file { ContractID, ClubID, S3Key, FileName }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykey VARCHAR(255) DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT k.`ClubID`, k.`FileS3Key` INTO myclub, mykey FROM `ClubContracts` k WHERE k.`ContractID` = _ContractID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF mykey IS NULL THEN
        SELECT 117017 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, k.`ContractID`, k.`ClubID`, k.`FileS3Key` AS `S3Key`, k.`FileName`
        FROM `ClubContracts` k WHERE k.`ContractID` = _ContractID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
