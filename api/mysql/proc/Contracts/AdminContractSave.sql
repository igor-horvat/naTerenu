USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminContractSave`;
DELIMITER $$
CREATE PROCEDURE `AdminContractSave`(
    IN _AdminUserID  INT UNSIGNED,
    IN _ClubID       INT UNSIGNED,
    IN _ContractID   INT UNSIGNED,      -- 0 = a new record
    IN _Kind         VARCHAR(10),       -- dpa | terms | other
    IN _Status       VARCHAR(10),       -- draft | signed | ended
    IN _SignedOn     DATE,
    IN _EndedOn      DATE,
    IN _SignedByName VARCHAR(100),
    IN _PlanTerms    VARCHAR(500),
    IN _Notes        VARCHAR(1000)
)
MyProc:BEGIN
    -- The contract record of a club (PLAN §3.1 step 3: the data processing agreement, signed
    -- before the club becomes active): OUR ADMIN ONLY, audited by the API ('contract.save').
    -- A signed record needs its date. The PDF is AdminContractFileSet.
    -- Codes: 115203 | 117001 no such club | 117019 no such contract of that club |
    --        117006 unknown kind / status, or signed without a date.
    -- Sets: contract { ContractID, ClubID }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myid INT UNSIGNED DEFAULT 0;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID) THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('dpa', 'terms', 'other') OR IFNULL(_Status, '') NOT IN ('draft', 'signed', 'ended')
       OR (_Status = 'signed' AND _SignedOn IS NULL) THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ContractID, 0) > 0 THEN
        IF NOT EXISTS (SELECT 1 FROM `ClubContracts` k WHERE k.`ContractID` = _ContractID AND k.`ClubID` = _ClubID) THEN
            SELECT 117019 AS exit_code; LEAVE MyProc;
        END IF;
        UPDATE `ClubContracts` SET `Kind` = _Kind, `Status` = _Status, `SignedOn` = _SignedOn, `EndedOn` = _EndedOn,
               `SignedByName` = LEFT(TRIM(IFNULL(_SignedByName, '')), 100), `PlanTerms` = LEFT(TRIM(IFNULL(_PlanTerms, '')), 500),
               `Notes` = LEFT(TRIM(IFNULL(_Notes, '')), 1000)
            WHERE `ContractID` = _ContractID;
        SET myid = _ContractID;
    ELSE
        INSERT INTO `ClubContracts` (`ClubID`, `Kind`, `Status`, `SignedOn`, `EndedOn`, `SignedByName`, `PlanTerms`, `Notes`, `CreatedByUserID`)
            VALUES (_ClubID, _Kind, _Status, _SignedOn, _EndedOn, LEFT(TRIM(IFNULL(_SignedByName, '')), 100),
                    LEFT(TRIM(IFNULL(_PlanTerms, '')), 500), LEFT(TRIM(IFNULL(_Notes, '')), 1000), _AdminUserID);
        SET myid = LAST_INSERT_ID();
    END IF;
    SELECT 'contract' AS _set, myid AS `ContractID`, _ClubID AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
