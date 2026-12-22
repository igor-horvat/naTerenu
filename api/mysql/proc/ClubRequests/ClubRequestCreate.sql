USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRequestCreate`;
DELIMITER $$
CREATE PROCEDURE `ClubRequestCreate`(
    IN _UserID         INT UNSIGNED,
    IN _Oib            VARCHAR(11),
    IN _LegalName      VARCHAR(200),
    IN _ShortName      VARCHAR(60),
    IN _Slug           VARCHAR(60),      -- made by the API from the short name (slugOf); a taken one gets -2, -3 ...
    IN _Address        VARCHAR(200),
    IN _PostalCode     VARCHAR(10),
    IN _City           VARCHAR(80),
    IN _RnoNumber      VARCHAR(20),
    IN _LegalForm      VARCHAR(10),      -- udruga | sdd | doo | obrt | ustanova
    IN _InVat          TINYINT UNSIGNED,
    IN _ProfitTaxPayer TINYINT UNSIGNED,
    IN _Bookkeeping    VARCHAR(6),       -- single | double
    IN _FoundedYear    SMALLINT UNSIGNED,
    IN _RoleClaimed    VARCHAR(15),      -- president | treasurer | secretary
    IN _PresidentEmail VARCHAR(100),     -- when the asker is not the president
    IN _PresidentName  VARCHAR(100),
    IN _Note           VARCHAR(500),
    IN _Sports         JSON              -- task 69, "Koji sport?": [{"SportID": n, "Name": ""}] (SportsPick); NULL = none
)
MyProc:BEGIN
    -- A BOARD MEMBER ASKS FOR THEIR CLUB (PLAN §3.1 steps 1-3): any signed-in, verified account.
    -- The club's row is made in status 'requested' -- nobody has a role there, it sends nothing
    -- and nobody but our admin sees it -- with the data and the tax profile as typed, and the
    -- request keeps a copy of what was typed. Our admin approves or refuses
    -- (AdminClubRequestApprove / AdminClubRequestRefuse). At most 3 open requests per account.
    -- Codes: 115203 no such active account | 117011 the OIB's checksum | 117006 unknown role,
    --        legal form or bookkeeping | 117021 a club with that OIB is in Na Terenu ("ask your
    --        president for an invitation") | 117022 a request for it is waiting | 117029 too
    --        many open requests | 118031 not a sport of the list | 118032 Ostalo without its name | 118033 more than
    --        10 sports | 117010 rolled back.
    -- THE SPORTS (task 69, PLAN §3.1 step 1 "Koji sport?"): kept with the request (ClubRequestSports); the approval makes
    -- the club's sections from them, each with the sport's default medical interval.
    -- Sets: request { RequestID, ClubID, Status, InRegistry, Sports }.
    DECLARE myvalid TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT NULL;
    DECLARE myslug VARCHAR(60) DEFAULT LEFT(IFNULL(_Slug, ''), 60);
    DECLARE mybase VARCHAR(60) DEFAULT LEFT(IFNULL(_Slug, ''), 56);
    DECLARE myn INT DEFAULT 1;
    DECLARE myinreg TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrequest INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mysports INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubRequestCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _UserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL) THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `OibCheck`(_Oib, myvalid);
    IF myvalid = 0 THEN
        SELECT 117011 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_RoleClaimed, '') NOT IN ('president', 'treasurer', 'secretary')
       OR IFNULL(_LegalForm, '') NOT IN ('udruga', 'sdd', 'doo', 'obrt', 'ustanova')
       OR IFNULL(_Bookkeeping, '') NOT IN ('single', 'double')
       OR TRIM(IFNULL(_LegalName, '')) = '' OR TRIM(IFNULL(_ShortName, '')) = '' OR CHAR_LENGTH(myslug) < 3 THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`Status` INTO mystate FROM `Clubs` c WHERE c.`Oib` = _Oib LIMIT 1;
    IF mystate = 'requested' THEN
        SELECT 117022 AS exit_code; LEAVE MyProc;
    ELSEIF mystate IS NOT NULL THEN
        SELECT 117021 AS exit_code; LEAVE MyProc;
    END IF;
    IF (SELECT COUNT(*) FROM `ClubRequests` q WHERE q.`UserID` = _UserID AND q.`Status` = 'open') >= 3 THEN
        SELECT 117029 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `SportsPick`(_Sports, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    -- The slug is the club's address later (/k/<slug>): a taken one gets a number.
    WHILE EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`Slug` = myslug) AND myn < 200 DO
        SET myn = myn + 1;
        SET myslug = CONCAT(mybase, '-', myn);
    END WHILE;
    SET myinreg = IF(EXISTS (SELECT 1 FROM `RnoRegistry` r WHERE r.`Oib` = _Oib AND r.`Status` = 'listed'), 1, 0);
    START TRANSACTION;
    INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Address`, `PostalCode`, `City`, `LegalForm`,
                         `InVat`, `ProfitTaxPayer`, `Bookkeeping`, `RnoNumber`, `FoundedYear`, `Status`, `CreatedByUserID`)
        VALUES (_Oib, LEFT(TRIM(_LegalName), 200), LEFT(TRIM(_ShortName), 60), myslug, LEFT(TRIM(IFNULL(_Address, '')), 200),
                LEFT(TRIM(IFNULL(_PostalCode, '')), 10), LEFT(TRIM(IFNULL(_City, '')), 80), _LegalForm,
                IF(IFNULL(_InVat, 0) = 1, 1, 0), IF(IFNULL(_ProfitTaxPayer, 0) = 1, 1, 0), _Bookkeeping,
                LEFT(TRIM(IFNULL(_RnoNumber, '')), 20), NULLIF(IFNULL(_FoundedYear, 0), 0), 'requested', _UserID);
    SET myclub = LAST_INSERT_ID();
    INSERT INTO `ClubRequests` (`ClubID`, `UserID`, `Oib`, `LegalName`, `ShortName`, `Address`, `PostalCode`, `City`, `RnoNumber`,
                                `LegalForm`, `InVat`, `ProfitTaxPayer`, `Bookkeeping`, `FoundedYear`, `RoleClaimed`,
                                `PresidentEmail`, `PresidentName`, `Note`, `InRegistry`, `Status`)
        VALUES (myclub, _UserID, _Oib, LEFT(TRIM(_LegalName), 200), LEFT(TRIM(_ShortName), 60), LEFT(TRIM(IFNULL(_Address, '')), 200),
                LEFT(TRIM(IFNULL(_PostalCode, '')), 10), LEFT(TRIM(IFNULL(_City, '')), 80), LEFT(TRIM(IFNULL(_RnoNumber, '')), 20),
                _LegalForm, IF(IFNULL(_InVat, 0) = 1, 1, 0), IF(IFNULL(_ProfitTaxPayer, 0) = 1, 1, 0), _Bookkeeping,
                NULLIF(IFNULL(_FoundedYear, 0), 0), _RoleClaimed,
                IF(_RoleClaimed = 'president', '', LOWER(LEFT(TRIM(IFNULL(_PresidentEmail, '')), 100))),
                IF(_RoleClaimed = 'president', '', LEFT(TRIM(IFNULL(_PresidentName, '')), 100)),
                LEFT(TRIM(IFNULL(_Note, '')), 500), myinreg, 'open');
    SET myrequest = LAST_INSERT_ID();
    INSERT INTO `ClubRequestSports` (`RequestID`, `SportID`, `Name`)
        SELECT myrequest, p.`SportID`, p.`Name` FROM `tmpSportsPick` p ORDER BY p.`SortOrder`, p.`Name`;
    SET mysports = ROW_COUNT();
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpSportsPick`;
    SELECT 'request' AS _set, myrequest AS `RequestID`, myclub AS `ClubID`, 'open' AS `Status`, myinreg AS `InRegistry`,
        mysports AS `Sports`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
