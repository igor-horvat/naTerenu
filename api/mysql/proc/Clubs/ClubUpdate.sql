USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubUpdate`;
DELIMITER $$
CREATE PROCEDURE `ClubUpdate`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _Changes JSON              -- only the keys to change; shapes checked by the DTO
)
MyProc:BEGIN
    -- The president changes the club's data, the tax profile and the settings (PLAN §2.1,
    -- §3.1 steps 2 and 4). ONLY THE PRESIDENT (117002 for every other role); then the status
    -- guard (ClubWriteCheck). _Changes carries only the keys that change (a key that is absent
    -- keeps its column); the OIB, the slug and the status are NOT changed here (our admin's).
    -- Keys: LegalName, ShortName, Address, PostalCode, City, LegalForm, InVat, ProfitTaxPayer,
    --       Bookkeeping, RnoNumber, RegistryNumber, ActivityCode, FoundedYear, ContactEmail,
    --       ContactPhone, Website, ChargeRunDay, AutoIssueCharges, PhotosInMinorsChats,
    --       ParentChats, SecretarySeesBackground (the route asks the step-up for it: task 21), MembersSeeList,
    --       ManagersTakeAttendance, ManagersEditEvents (task 16), PublicPage, BackgroundMonths (task 21: 1-36). (The reminder steps: ClubDunningStepsSave, task 15.)
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117020 nothing valid to change.
    -- Sets: club { ClubID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myoldname, mynewname VARCHAR(200) DEFAULT '';
    DECLARE myoldaddr, mynewaddr VARCHAR(300) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Changes IS NULL OR JSON_TYPE(_Changes) <> 'OBJECT' OR JSON_LENGTH(_Changes) = 0 THEN
        SELECT 117020 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 25: the name and the address as they were (a change of either in an active club is noted for the registers)
    SELECT c.`LegalName`, CONCAT_WS(', ', NULLIF(TRIM(c.`Address`), ''), NULLIF(TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)), ''))
        INTO myoldname, myoldaddr FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    UPDATE `Clubs` c SET
        c.`LegalName`      = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.LegalName'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.LegalName'))), 200), c.`LegalName`),
        c.`ShortName`      = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ShortName'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.ShortName'))), 60), c.`ShortName`),
        c.`Address`        = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.Address'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.Address'))), 200), c.`Address`),
        c.`PostalCode`     = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.PostalCode'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.PostalCode'))), 10), c.`PostalCode`),
        c.`City`           = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.City'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.City'))), 80), c.`City`),
        c.`LegalForm`      = IF(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.LegalForm')) IN ('udruga', 'sdd', 'doo', 'obrt', 'ustanova'), JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.LegalForm')), c.`LegalForm`),
        c.`InVat`          = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.InVat'), IF(JSON_EXTRACT(_Changes, '$.InVat') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`InVat`),
        c.`ProfitTaxPayer` = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ProfitTaxPayer'), IF(JSON_EXTRACT(_Changes, '$.ProfitTaxPayer') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`ProfitTaxPayer`),
        c.`Bookkeeping`    = IF(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.Bookkeeping')) IN ('single', 'double'), JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.Bookkeeping')), c.`Bookkeeping`),
        c.`RnoNumber`      = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.RnoNumber'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.RnoNumber'))), 20), c.`RnoNumber`),
        c.`RegistryNumber` = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.RegistryNumber'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.RegistryNumber'))), 20), c.`RegistryNumber`),
        c.`ActivityCode`   = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ActivityCode'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.ActivityCode'))), 10), c.`ActivityCode`),
        c.`FoundedYear`    = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.FoundedYear'), IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.FoundedYear')) = 'NULL', NULL, CAST(JSON_EXTRACT(_Changes, '$.FoundedYear') AS UNSIGNED)), c.`FoundedYear`),
        c.`ContactEmail`   = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ContactEmail'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.ContactEmail'))), 100), c.`ContactEmail`),
        c.`ContactPhone`   = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ContactPhone'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.ContactPhone'))), 20), c.`ContactPhone`),
        c.`Website`        = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.Website'), LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.Website'))), 200), c.`Website`),
        c.`ChargeRunDay`   = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ChargeRunDay'), LEAST(GREATEST(CAST(JSON_EXTRACT(_Changes, '$.ChargeRunDay') AS UNSIGNED), 1), 28), c.`ChargeRunDay`),
        c.`AutoIssueCharges`        = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.AutoIssueCharges'), IF(JSON_EXTRACT(_Changes, '$.AutoIssueCharges') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`AutoIssueCharges`),
        c.`PhotosInMinorsChats`     = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.PhotosInMinorsChats'), IF(JSON_EXTRACT(_Changes, '$.PhotosInMinorsChats') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`PhotosInMinorsChats`),
        c.`ParentChats`             = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ParentChats'), IF(JSON_EXTRACT(_Changes, '$.ParentChats') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`ParentChats`),
        c.`SecretarySeesBackground` = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.SecretarySeesBackground'), IF(JSON_EXTRACT(_Changes, '$.SecretarySeesBackground') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`SecretarySeesBackground`),
        c.`BackgroundMonths`        = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.BackgroundMonths'), LEAST(GREATEST(CAST(JSON_EXTRACT(_Changes, '$.BackgroundMonths') AS UNSIGNED), 1), 36), c.`BackgroundMonths`),
        c.`MembersSeeList`          = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.MembersSeeList'), IF(JSON_EXTRACT(_Changes, '$.MembersSeeList') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`MembersSeeList`),
        c.`ManagersTakeAttendance`  = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ManagersTakeAttendance'), IF(JSON_EXTRACT(_Changes, '$.ManagersTakeAttendance') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`ManagersTakeAttendance`),
        c.`ManagersEditEvents`      = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.ManagersEditEvents'), IF(JSON_EXTRACT(_Changes, '$.ManagersEditEvents') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`ManagersEditEvents`),
        c.`PublicPage`              = IF(JSON_CONTAINS_PATH(_Changes, 'one', '$.PublicPage'), IF(JSON_EXTRACT(_Changes, '$.PublicPage') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0), c.`PublicPage`)
        WHERE c.`ClubID` = _ClubID;
    -- task 25: THE REGISTERS' CHANGES, in the same call (ClubRegisterChangeNote writes only for an active / paused club and a real
    -- change): the name (LegalName) and the address (street, postal code and city as one)
    SELECT c.`LegalName`, CONCAT_WS(', ', NULLIF(TRIM(c.`Address`), ''), NULLIF(TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)), ''))
        INTO mynewname, mynewaddr FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    CALL `ClubRegisterChangeNote`(_ClubID, 'name', myoldname, mynewname, _UserID);
    CALL `ClubRegisterChangeNote`(_ClubID, 'address', myoldaddr, mynewaddr, _UserID);
    SELECT 'club' AS _set, _ClubID AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
