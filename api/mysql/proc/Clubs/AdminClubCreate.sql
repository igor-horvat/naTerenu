USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubCreate`;
DELIMITER $$
CREATE PROCEDURE `AdminClubCreate`(
    IN _AdminUserID    INT UNSIGNED,
    IN _Oib            VARCHAR(11),
    IN _LegalName      VARCHAR(200),
    IN _ShortName      VARCHAR(60),
    IN _Slug           VARCHAR(60),      -- lower case letters, digits, '-' (the DTO checks)
    IN _Address        VARCHAR(200),
    IN _PostalCode     VARCHAR(10),
    IN _City           VARCHAR(80),
    IN _LegalForm      VARCHAR(10),      -- udruga | sdd | doo | obrt | ustanova
    IN _InVat          TINYINT UNSIGNED,
    IN _ProfitTaxPayer TINYINT UNSIGNED,
    IN _Bookkeeping    VARCHAR(6)        -- single | double
)
MyProc:BEGIN
    -- OUR ADMIN creates a club (PLAN §3.1 step 3: until the club request of task 07 exists this
    -- is how a club starts). It is made in SETUP: it works for its board and sends nothing to
    -- parents. The first president is invited right after it, by the API, with ClubRoleInvite
    -- (_ViaConsole = 1). Users.Role = 0 only; the API audits it ('club.create').
    -- Codes: 115203 not our admin | 117011 the OIB's checksum | 117013 a club with that OIB
    --        exists | 117014 the slug is taken | 117006 unknown legal form or bookkeeping.
    -- Sets: club { ClubID, Slug, Status }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myvalid TINYINT UNSIGNED DEFAULT 0;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `OibCheck`(_Oib, myvalid);
    IF myvalid = 0 THEN
        SELECT 117011 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_LegalForm, '') NOT IN ('udruga', 'sdd', 'doo', 'obrt', 'ustanova')
       OR IFNULL(_Bookkeeping, '') NOT IN ('single', 'double') THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`Oib` = _Oib) THEN
        SELECT 117013 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`Slug` = _Slug) THEN
        SELECT 117014 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Address`, `PostalCode`, `City`, `LegalForm`,
                         `InVat`, `ProfitTaxPayer`, `Bookkeeping`, `Status`, `CreatedByUserID`)
        VALUES (_Oib, LEFT(TRIM(_LegalName), 200), LEFT(TRIM(_ShortName), 60), _Slug, LEFT(TRIM(IFNULL(_Address, '')), 200),
                LEFT(TRIM(IFNULL(_PostalCode, '')), 10), LEFT(TRIM(IFNULL(_City, '')), 80), _LegalForm,
                IF(IFNULL(_InVat, 0) = 1, 1, 0), IF(IFNULL(_ProfitTaxPayer, 0) = 1, 1, 0), _Bookkeeping, 'setup', _AdminUserID);
    SELECT 'club' AS _set, LAST_INSERT_ID() AS `ClubID`, _Slug AS `Slug`, 'setup' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
