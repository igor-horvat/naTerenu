USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGet`;
DELIMITER $$
CREATE PROCEDURE `ClubGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- One club, for somebody with a role in it. THE API DOES NOT SEND WHAT THE SCREEN DOES NOT
    -- SHOW (PLAN §5.12): a coach and a team manager get the club's card; the board (president,
    -- treasurer, secretary) also the tax profile, the settings and the structure's counts; the
    -- bank accounts only the president and the treasurer.
    -- Codes: 117001 no such club / no role there.
    -- Sets: club (one row; board-only columns are NULL for the others), my { IsPresident, ... },
    --       tax { PlainCase, OffersBooks, FiscalNotice } (what the tax profile switches,
    --       ClubTaxSwitchesGet; the board only: no row for the others), bankAccounts, seasons,
    --       sections, places, groups (the caller's groups for a coach / manager; all for the
    --       board; EVERY season's, with IsCurrent -- a screen that offers groups shows the
    --       current season's; the groups with their coaches and members: ClubGroupsGet),
    --       features { Feature, Task, Offered, Enabled, IsOn } (task 69: the offered ones; ClubFeaturesGet). A section
    --       carries its sport (SportID, SportCode, SportKind, SportNameHr, SportNameEn, SportMedicalMonths).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE myplain, mybooks, mynotice TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mytreas = 1 OR mysec = 1, 1, 0);
    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName`, c.`LegalName`, c.`Slug`, c.`Address`, c.`PostalCode`, c.`City`,
        c.`Country`, c.`Status`, IF(c.`LogoS3Key` IS NULL, 0, 1) AS `HasLogo`,
        c.`ContactEmail`, c.`ContactPhone`, c.`Website`,
        IF(myboard = 1, c.`Oib`, NULL) AS `Oib`,
        IF(myboard = 1, c.`LegalForm`, NULL) AS `LegalForm`,
        IF(myboard = 1, c.`InVat`, NULL) AS `InVat`,
        IF(myboard = 1, c.`ProfitTaxPayer`, NULL) AS `ProfitTaxPayer`,
        IF(myboard = 1, c.`Bookkeeping`, NULL) AS `Bookkeeping`,
        IF(myboard = 1, c.`RnoNumber`, NULL) AS `RnoNumber`,
        IF(myboard = 1, c.`RegistryNumber`, NULL) AS `RegistryNumber`,
        IF(myboard = 1, c.`ActivityCode`, NULL) AS `ActivityCode`,
        IF(myboard = 1, c.`FoundedYear`, NULL) AS `FoundedYear`,
        IF(myboard = 1, c.`SafeguardingUserID`, NULL) AS `SafeguardingUserID`,
        IF(myboard = 1, (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = c.`SafeguardingUserID`), NULL) AS `SafeguardingName`,
        IF(myboard = 1, c.`ChargeRunDay`, NULL) AS `ChargeRunDay`,
        IF(myboard = 1, c.`AutoIssueCharges`, NULL) AS `AutoIssueCharges`,
        IF(myboard = 1, c.`PhotosInMinorsChats`, NULL) AS `PhotosInMinorsChats`,
        IF(myboard = 1, c.`ParentChats`, NULL) AS `ParentChats`,
        IF(myboard = 1, c.`SecretarySeesBackground`, NULL) AS `SecretarySeesBackground`,
        IF(myboard = 1, c.`BackgroundMonths`, NULL) AS `BackgroundMonths`,
        IF(myboard = 1, c.`MembersSeeList`, NULL) AS `MembersSeeList`,
        IF(myboard = 1, c.`ManagersTakeAttendance`, NULL) AS `ManagersTakeAttendance`,
        IF(myboard = 1, c.`ManagersEditEvents`, NULL) AS `ManagersEditEvents`,
        IF(myboard = 1, c.`PublicPage`, NULL) AS `PublicPage`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'my' AS _set, mypres AS `IsPresident`, mytreas AS `IsTreasurer`, mysec AS `IsSecretary`,
        mycoach AS `IsCoach`, mymgr AS `IsTeamManager`;
    CALL `ClubTaxSwitchesGet`(_ClubID, myplain, mybooks, mynotice);
    SELECT 'tax' AS _set, myplain AS `PlainCase`, mybooks AS `OffersBooks`, mynotice AS `FiscalNotice`
        FROM DUAL WHERE myboard = 1;
    SELECT 'bankAccounts' AS _set, b.`BankAccountID`, b.`Iban`, b.`BankName`, b.`HolderName`, b.`OpeningBalance`,
        b.`OpeningDate`, b.`IsDefault`, b.`Active`
        FROM `ClubBankAccounts` b
        WHERE (mypres = 1 OR mytreas = 1) AND b.`ClubID` = _ClubID
        ORDER BY b.`IsDefault` DESC, b.`BankAccountID`;
    SELECT 'seasons' AS _set, s.`SeasonID`, s.`Name`, s.`StartDate`, s.`EndDate`, s.`IsCurrent`
        FROM `Seasons` s WHERE s.`ClubID` = _ClubID ORDER BY s.`StartDate` DESC;
    SELECT 'sections' AS _set, s.`SectionID`, s.`Sport`, s.`MedicalMonths`, s.`Active`,
           s.`SportID`, sp.`Code` AS `SportCode`, sp.`Kind` AS `SportKind`, sp.`NameHr` AS `SportNameHr`, sp.`NameEn` AS `SportNameEn`,
           sp.`MedicalMonths` AS `SportMedicalMonths`
        FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
        WHERE s.`ClubID` = _ClubID ORDER BY s.`Sport`;
    -- What the club's sports switch on (task 69, PLAN §4.17): the offered features only, for every role (the menus follow
    -- them); the president switches them in Postavke kluba > Moduli (ClubFeatureSet).
    CALL `ClubFeaturesGet`(_ClubID);
    SELECT 'features' AS _set, f.`Feature`, f.`Task`, f.`Offered`, f.`Enabled`, f.`IsOn`
        FROM `tmpClubFeatures` f WHERE f.`Offered` = 1 ORDER BY f.`SortOrder`;
    DROP TEMPORARY TABLE IF EXISTS `tmpClubFeatures`;
    SELECT 'places' AS _set, p.`PlaceID`, p.`Name`, p.`Address`, p.`Kind`, p.`Active`
        FROM `Places` p WHERE p.`ClubID` = _ClubID ORDER BY p.`Active` DESC, p.`Name`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`GroupKey`, g.`SeasonID`, g.`SectionID`, g.`Name`, g.`BornFrom`, g.`BornTo`,
        g.`PlaceID`, IFNULL(p.`Name`, '') AS `PlaceName`, g.`TakesNewMembers`, g.`Active`, s.`IsCurrent`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
        LEFT JOIN `Places` p ON p.`PlaceID` = g.`PlaceID`
        WHERE g.`ClubID` = _ClubID
          AND (myboard = 1 OR EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                      WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1))
        ORDER BY s.`IsCurrent` DESC, g.`SeasonID` DESC, g.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
