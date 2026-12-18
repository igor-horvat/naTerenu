USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonChildAdd`;
DELIMITER $$
CREATE PROCEDURE `PersonChildAdd`(
    IN _UserID    INT UNSIGNED,
    IN _Name      VARCHAR(50),
    IN _Surname   VARCHAR(50),
    IN _BirthDate DATE,             -- required, not in the future (the API checks the shape)
    IN _Sex       VARCHAR(1),       -- '' | m | f
    IN _Relation  VARCHAR(20)       -- mother | father | legal_guardian
)
MyProc:BEGIN
    -- "Add a child" in Moja djeca, before any club (PLAN §4.1 step 5). WHOEVER ADDS A CHILD IS
    -- ITS FIRST GUARDIAN (level full), so the relation must be one a guardian has: mother,
    -- father or legal guardian (a grandmother does not add a child: a guardian invites her).
    -- A child here is under 18 (an adult is their own person, with an own account).
    -- At most 20 children per account (a typo guard, not a rule of the plan).
    -- Codes: 117311 unknown relation | 117312 no name, no or a future birth date, or 18 and over
    --      | 117316 too many children | 117310 rolled back.
    -- Sets: child { PersonID, GuardianID }.
    DECLARE myperson INT UNSIGNED DEFAULT 0;
    DECLARE myguardian INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('PersonChildAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117310 AS exit_code;
    END;
    IF IFNULL(_Relation, '') NOT IN ('mother', 'father', 'legal_guardian') THEN
        SELECT 117311 AS exit_code; LEAVE MyProc;
    END IF;
    IF TRIM(IFNULL(_Name, '')) = '' OR _BirthDate IS NULL OR _BirthDate > CURDATE()
       OR TIMESTAMPDIFF(YEAR, _BirthDate, CURDATE()) >= 18 THEN
        SELECT 117312 AS exit_code; LEAVE MyProc;
    END IF;
    IF (SELECT COUNT(*) FROM `Guardians` g WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL) >= 20 THEN
        SELECT 117316 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `CreatedByUserID`)
        VALUES (NULL, LEFT(TRIM(_Name), 50), LEFT(TRIM(IFNULL(_Surname, '')), 50), _BirthDate,
                IF(IFNULL(_Sex, '') IN ('m', 'f'), _Sex, ''), _UserID);
    SET myperson = LAST_INSERT_ID();
    CALL `GuardianAttach`(myperson, _UserID, _Relation, 'full', _UserID, myguardian, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'child' AS _set, myperson AS `PersonID`, myguardian AS `GuardianID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
