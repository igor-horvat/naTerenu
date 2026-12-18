USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminContractFileSet`;
DELIMITER $$
CREATE PROCEDURE `AdminContractFileSet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ContractID  INT UNSIGNED,
    IN _S3Key       VARCHAR(255),      -- the key the API just stored under contracts/<ContractID>/
    IN _FileName    VARCHAR(200)
)
MyProc:BEGIN
    -- The signed PDF of a contract (S3; disk in the code profile): our admin only. The old
    -- key comes back so the API deletes the old file after the commit.
    -- Codes: 115203 | 117019 no such contract.
    -- Sets: file { ContractID, ClubID, OldKey }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myold VARCHAR(255) DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT k.`ClubID`, k.`FileS3Key` INTO myclub, myold FROM `ClubContracts` k WHERE k.`ContractID` = _ContractID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ClubContracts` SET `FileS3Key` = NULLIF(IFNULL(_S3Key, ''), ''), `FileName` = LEFT(TRIM(IFNULL(_FileName, '')), 200)
        WHERE `ContractID` = _ContractID;
    SELECT 'file' AS _set, _ContractID AS `ContractID`, myclub AS `ClubID`, myold AS `OldKey`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
