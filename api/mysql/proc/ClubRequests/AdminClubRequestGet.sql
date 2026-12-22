USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubRequestGet`;
DELIMITER $$
CREATE PROCEDURE `AdminClubRequestGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _RequestID   INT UNSIGNED
)
MyProc:BEGIN
    -- One club request for our admin (PLAN §3.1 step 3): WHAT WAS TYPED, THE REGISTER'S DATA
    -- BESIDE IT, who asks and as what, and the club's contract record -- the approval needs a
    -- signed DPA with its PDF there. Users.Role = 0 only; the API audits the read.
    -- Codes: 115203 | 117023 no such request.
    -- Sets: request (one row), sports (task 69: SportID, Code, Kind, NameHr, NameEn, Name, MedicalMonths), registry (0..1: our copy of the RNO row for that OIB, listed or
    --       gone), contracts (the club's), others (earlier requests for the same OIB).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myoib CHAR(11) DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT q.`Oib`, q.`ClubID` INTO myoib, myclub FROM `ClubRequests` q WHERE q.`RequestID` = _RequestID LIMIT 1;
    IF myoib IS NULL THEN
        SELECT 117023 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'request' AS _set, q.`RequestID`, q.`ClubID`, q.`Oib`, q.`LegalName`, q.`ShortName`, q.`Address`, q.`PostalCode`,
        q.`City`, q.`RnoNumber`, q.`LegalForm`, q.`InVat`, q.`ProfitTaxPayer`, q.`Bookkeeping`, q.`FoundedYear`,
        q.`RoleClaimed`, q.`PresidentEmail`, q.`PresidentName`, q.`Note`, q.`InRegistry`, q.`Status`, q.`RefuseReason`,
        q.`CreatedAt`, q.`DecidedAt`, q.`UserID` AS `AskerUserID`,
        TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, ''))) AS `AskerName`, IFNULL(u.`Email`, '') AS `AskerEmail`,
        IFNULL(u.`Phone`, '') AS `AskerPhone`,
        c.`Slug`, c.`Status` AS `ClubStatus`,
        TRIM(CONCAT(IFNULL(d.`Name`, ''), ' ', IFNULL(d.`Surname`, ''))) AS `DecidedBy`
        FROM `ClubRequests` q
        LEFT JOIN `Users` u ON u.`UserID` = q.`UserID`
        LEFT JOIN `Users` d ON d.`UserID` = q.`DecidedByUserID`
        LEFT JOIN `Clubs` c ON c.`ClubID` = q.`ClubID`
        WHERE q.`RequestID` = _RequestID;
    SELECT 'sports' AS _set, rs.`SportID`, sp.`Code`, sp.`Kind`, sp.`NameHr`, sp.`NameEn`, rs.`Name`, sp.`MedicalMonths`
        FROM `ClubRequestSports` rs INNER JOIN `Sports` sp ON sp.`SportID` = rs.`SportID`
        WHERE rs.`RequestID` = _RequestID ORDER BY sp.`SortOrder`, rs.`Name`;
    SELECT 'registry' AS _set, r.`Oib`, r.`RnoNumber`, r.`Name`, r.`Address`, r.`PostalCode`, r.`City`, r.`LegalForm`,
        r.`Status`, r.`LoadedAt`, r.`GoneAt`
        FROM `RnoRegistry` r WHERE r.`Oib` = myoib;
    SELECT 'contracts' AS _set, k.`ContractID`, k.`Kind`, k.`Status`, k.`SignedOn`, k.`EndedOn`, k.`SignedByName`, k.`PlanTerms`,
        k.`Notes`, k.`FileName`, IF(k.`FileS3Key` IS NULL, 0, 1) AS `HasFile`, k.`CreatedAt`
        FROM `ClubContracts` k WHERE myclub IS NOT NULL AND k.`ClubID` = myclub
        ORDER BY k.`ContractID` DESC;
    SELECT 'others' AS _set, o.`RequestID`, o.`Status`, o.`RefuseReason`, o.`CreatedAt`, o.`DecidedAt`
        FROM `ClubRequests` o WHERE o.`Oib` = myoib AND o.`RequestID` <> _RequestID
        ORDER BY o.`RequestID` DESC LIMIT 20;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
