USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachProfileApply`;
DELIMITER $$
CREATE PROCEDURE `CoachProfileApply`(
    IN  _ClubID      INT UNSIGNED,
    IN  _CoachUserID INT UNSIGNED,
    IN  _Changes     JSON,             -- only the keys that change (CoachProfileDto / a proposal's Changes)
    IN  _ByUserID    INT UNSIGNED,     -- who writes it (the president, the secretary; a proposal: who accepted it)
    IN  _DryRun      TINYINT UNSIGNED, -- 1 = only check the values (a coach's proposal before it is stored)
    OUT _Code        INT
)
MyProc:BEGIN
    -- THE ONE WRITER OF A COACH'S PROFILE (PLAN §4.12 step 1; task 21): CoachProfileSave and an accepted proposal
    -- (CoachProposalDecide) both come here, and a proposal is checked here before it is stored. _Changes carries only the
    -- keys that change; an absent key keeps its value (a new profile starts empty). Keys: Level (1-5 | null), InRegister
    -- (true / false | null = not entered), RegisterNumber, Pedagogical, MentorName, MentorLevel (3-5 | null), LicenceNumber,
    -- LicenceValidUntil, TrainingHours (0-2000 | null), TrainingFrom, HasContract, ContractFrom, BirthDate (days as
    -- 'YYYY-MM-DD' | null). NOTHING HERE BLOCKS AN ASSIGNMENT: the warnings are CoachWarningsFill's.
    -- Codes: 117905 a value out of range | 117911 a mentor below level 3 | 117912 a date of birth that cannot be a coach's.
    -- Internal: no transaction (the caller's), no result set.
    DECLARE myexists TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel INT DEFAULT NULL;
    DECLARE myinreg TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myregno VARCHAR(30) DEFAULT '';
    DECLARE myped TINYINT UNSIGNED DEFAULT 0;
    DECLARE mymentor VARCHAR(101) DEFAULT '';
    DECLARE mymentorlevel INT DEFAULT NULL;
    DECLARE mylicno VARCHAR(40) DEFAULT '';
    DECLARE mylicuntil DATE DEFAULT NULL;
    DECLARE myhours INT DEFAULT NULL;
    DECLARE mytrainfrom DATE DEFAULT NULL;
    DECLARE myhascontract TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycontractfrom DATE DEFAULT NULL;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0;
    IF _Changes IS NULL OR JSON_TYPE(_Changes) <> 'OBJECT' OR JSON_LENGTH(_Changes) = 0 THEN
        SET _Code = 117905; LEAVE MyProc;
    END IF;
    SELECT 1, p.`Level`, p.`InRegister`, p.`RegisterNumber`, p.`Pedagogical`, p.`MentorName`, p.`MentorLevel`, p.`LicenceNumber`,
           p.`LicenceValidUntil`, p.`TrainingHours`, p.`TrainingFrom`, p.`HasContract`, p.`ContractFrom`, p.`BirthDate`
        INTO myexists, mylevel, myinreg, myregno, myped, mymentor, mymentorlevel, mylicno, mylicuntil, myhours, mytrainfrom,
             myhascontract, mycontractfrom, mybirth
        FROM `CoachProfiles` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = _CoachUserID LIMIT 1;
    -- the keys that are there
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.Level') THEN
        SET mylevel = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.Level')) = 'NULL', NULL, CAST(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.Level')) AS SIGNED));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.InRegister') THEN
        SET myinreg = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.InRegister')) = 'NULL', NULL,
                         IF(JSON_EXTRACT(_Changes, '$.InRegister') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.RegisterNumber') THEN
        SET myregno = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.RegisterNumber')) = 'NULL', '', LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.RegisterNumber'))), 30));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.Pedagogical') THEN
        SET myped = IF(JSON_EXTRACT(_Changes, '$.Pedagogical') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0);
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.MentorName') THEN
        SET mymentor = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.MentorName')) = 'NULL', '', LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.MentorName'))), 101));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.MentorLevel') THEN
        SET mymentorlevel = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.MentorLevel')) = 'NULL', NULL, CAST(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.MentorLevel')) AS SIGNED));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.LicenceNumber') THEN
        SET mylicno = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.LicenceNumber')) = 'NULL', '', LEFT(TRIM(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.LicenceNumber'))), 40));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.LicenceValidUntil') THEN
        SET mylicuntil = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.LicenceValidUntil')) = 'NULL' OR JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.LicenceValidUntil')) = '', NULL,
                            STR_TO_DATE(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.LicenceValidUntil')), '%Y-%m-%d'));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.TrainingHours') THEN
        SET myhours = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.TrainingHours')) = 'NULL', NULL, CAST(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.TrainingHours')) AS SIGNED));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.TrainingFrom') THEN
        SET mytrainfrom = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.TrainingFrom')) = 'NULL' OR JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.TrainingFrom')) = '', NULL,
                             STR_TO_DATE(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.TrainingFrom')), '%Y-%m-%d'));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.HasContract') THEN
        SET myhascontract = IF(JSON_EXTRACT(_Changes, '$.HasContract') IN (CAST('true' AS JSON), CAST('1' AS JSON)), 1, 0);
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.ContractFrom') THEN
        SET mycontractfrom = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.ContractFrom')) = 'NULL' OR JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.ContractFrom')) = '', NULL,
                                STR_TO_DATE(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.ContractFrom')), '%Y-%m-%d'));
    END IF;
    IF JSON_CONTAINS_PATH(_Changes, 'one', '$.BirthDate') THEN
        SET mybirth = IF(JSON_TYPE(JSON_EXTRACT(_Changes, '$.BirthDate')) = 'NULL' OR JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.BirthDate')) = '', NULL,
                         STR_TO_DATE(JSON_UNQUOTE(JSON_EXTRACT(_Changes, '$.BirthDate')), '%Y-%m-%d'));
    END IF;
    SET myped = IFNULL(myped, 0), myhascontract = IFNULL(myhascontract, 0), myregno = IFNULL(myregno, ''), mymentor = IFNULL(mymentor, ''), mylicno = IFNULL(mylicno, '');
    -- not in the register: no number; no contract: no day
    IF IFNULL(myinreg, 0) <> 1 THEN SET myregno = ''; END IF;
    IF myhascontract = 0 THEN SET mycontractfrom = NULL; END IF;
    -- the ranges (coachRules.ts profileValuesOk is the twin)
    IF (mylevel IS NOT NULL AND (mylevel < 1 OR mylevel > 5))
       OR (myhours IS NOT NULL AND (myhours < 0 OR myhours > 2000))
       OR (mylicuntil IS NOT NULL AND (mylicuntil < '1990-01-01' OR mylicuntil > mytoday + INTERVAL 20 YEAR))
       OR (mytrainfrom IS NOT NULL AND (mytrainfrom > mytoday OR mytrainfrom < mytoday - INTERVAL 10 YEAR))
       OR (mycontractfrom IS NOT NULL AND (mycontractfrom > mytoday + INTERVAL 1 YEAR OR mycontractfrom < '1950-01-01')) THEN
        SET _Code = 117905; LEAVE MyProc;
    END IF;
    IF mymentorlevel IS NOT NULL AND (mymentorlevel < 3 OR mymentorlevel > 5) THEN
        SET _Code = 117911; LEAVE MyProc;
    END IF;
    IF mybirth IS NOT NULL AND (mybirth > mytoday - INTERVAL 14 YEAR OR mybirth < mytoday - INTERVAL 100 YEAR) THEN
        SET _Code = 117912; LEAVE MyProc;
    END IF;
    IF IFNULL(_DryRun, 0) = 1 THEN
        LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _CoachUserID), '');
    SET mybyname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _ByUserID), '');
    IF myexists = 1 THEN
        UPDATE `CoachProfiles` p SET p.`CoachName` = myname, p.`Level` = mylevel, p.`InRegister` = myinreg, p.`RegisterNumber` = myregno,
            p.`Pedagogical` = myped, p.`MentorName` = mymentor, p.`MentorLevel` = mymentorlevel, p.`LicenceNumber` = mylicno,
            p.`LicenceValidUntil` = mylicuntil, p.`TrainingHours` = myhours, p.`TrainingFrom` = mytrainfrom, p.`HasContract` = myhascontract,
            p.`ContractFrom` = mycontractfrom, p.`BirthDate` = mybirth, p.`UpdatedAt` = NOW(), p.`UpdatedByUserID` = NULLIF(_ByUserID, 0),
            p.`UpdatedByName` = mybyname
            WHERE p.`ClubID` = _ClubID AND p.`UserID` = _CoachUserID;
    ELSE
        INSERT INTO `CoachProfiles` (`ClubID`, `UserID`, `CoachName`, `Level`, `InRegister`, `RegisterNumber`, `Pedagogical`, `MentorName`,
            `MentorLevel`, `LicenceNumber`, `LicenceValidUntil`, `TrainingHours`, `TrainingFrom`, `HasContract`, `ContractFrom`, `BirthDate`,
            `UpdatedAt`, `UpdatedByUserID`, `UpdatedByName`)
        VALUES (_ClubID, _CoachUserID, myname, mylevel, myinreg, myregno, myped, mymentor, mymentorlevel, mylicno, mylicuntil, myhours,
            mytrainfrom, myhascontract, mycontractfrom, mybirth, NOW(), NULLIF(_ByUserID, 0), mybyname);
    END IF;
END $$

DELIMITER ;
