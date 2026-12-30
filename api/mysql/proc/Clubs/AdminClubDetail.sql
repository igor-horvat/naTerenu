USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubDetail`;
DELIMITER $$
CREATE PROCEDURE `AdminClubDetail`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- One club for the console (our admin; the API audits the read, 'club.view'): the club's
    -- card and tax profile, the people with a role, the pending invitations, the contracts.
    -- NOT the bank accounts' balances, and never members' data: our admin's support view of a
    -- club hides health data, criminal-record data, chat texts and OIBs (PLAN §2.1).
    -- Codes: 115203 | 117001.
    -- Sets: club, roles, invites, contracts, plan { EffectivePlanID, EffectiveCourts }, sections (task 69: SectionID, Sport, Active,
    --       MedicalMonths, SportID, Code, Kind, NameHr, NameEn), features (the offered ones: Feature, Task, Enabled, IsOn).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myeff, mycourts TINYINT UNSIGNED DEFAULT 1;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole > 1 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID) THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubEffectivePlanGet`(_ClubID, myeff, mycourts);
    SELECT 'club' AS _set, c.`ClubID`, c.`Oib`, c.`LegalName`, c.`ShortName`, c.`Slug`, c.`Address`, c.`PostalCode`, c.`City`,
        c.`Country`, c.`LegalForm`, c.`InVat`, c.`ProfitTaxPayer`, c.`Bookkeeping`, c.`RnoNumber`, c.`RegistryNumber`,
        c.`ActivityCode`, c.`FoundedYear`, c.`Status`, c.`StatusAt`, c.`PlanID`, c.`ContactEmail`, c.`ContactPhone`,
        c.`Website`, c.`SafeguardingUserID`, c.`PublicPage`, c.`CreatedAt`,
        (SELECT COUNT(*) FROM `ClubBankAccounts` b WHERE b.`ClubID` = c.`ClubID` AND b.`Active` = 1) AS `BankAccounts`,
        (SELECT COUNT(*) FROM `Seasons` s WHERE s.`ClubID` = c.`ClubID`) AS `Seasons`,
        (SELECT COUNT(*) FROM `ClubGroups` g WHERE g.`ClubID` = c.`ClubID` AND g.`Active` = 1) AS `Groups`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'roles' AS _set, r.`ClubRoleID`, r.`UserID`, u.`Name`, u.`Surname`, u.`Email`, r.`Role`, r.`FromDate`,
        IFNULL((SELECT GROUP_CONCAT(gc.`GroupID` ORDER BY gc.`GroupID` SEPARATOR ',')
                FROM `GroupCoaches` gc WHERE gc.`ClubRoleID` = r.`ClubRoleID`), '') AS `GroupIDs`
        FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1
        ORDER BY FIELD(r.`Role`, 'president', 'treasurer', 'secretary', 'coach', 'team_manager'), r.`ClubRoleID`;
    SELECT 'invites' AS _set, i.`InviteID`, i.`Email`, i.`Name`, i.`Role`, i.`GroupIDs`, i.`ExpiresAt`, i.`CreatedAt`
        FROM `Invites` i WHERE i.`ClubID` = _ClubID AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW()
        ORDER BY i.`InviteID`;
    SELECT 'contracts' AS _set, k.`ContractID`, k.`Kind`, k.`Status`, k.`SignedOn`, k.`EndedOn`, k.`SignedByName`,
        k.`PlanTerms`, k.`Notes`, IF(k.`FileS3Key` IS NULL, 0, 1) AS `HasFile`, k.`FileName`, k.`CreatedAt`
        FROM `ClubContracts` k WHERE k.`ClubID` = _ClubID ORDER BY k.`ContractID` DESC;
    SELECT 'plan' AS _set, myeff AS `EffectivePlanID`, mycourts AS `EffectiveCourts`;
    SELECT 'sections' AS _set, s.`SectionID`, s.`Sport`, s.`Active`, s.`MedicalMonths`, s.`SportID`, sp.`Code`, sp.`Kind`,
           sp.`NameHr`, sp.`NameEn`
        FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
        WHERE s.`ClubID` = _ClubID ORDER BY s.`Active` DESC, sp.`SortOrder`, s.`Sport`;
    CALL `ClubFeaturesGet`(_ClubID);
    SELECT 'features' AS _set, f.`Feature`, f.`Task`, f.`Enabled`, f.`IsOn`
        FROM `tmpClubFeatures` f WHERE f.`Offered` = 1 ORDER BY f.`SortOrder`;
    DROP TEMPORARY TABLE IF EXISTS `tmpClubFeatures`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
