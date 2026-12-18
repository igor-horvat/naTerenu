USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonUpdate`;
DELIMITER $$
CREATE PROCEDURE `PersonUpdate`(
    IN _UserID    INT UNSIGNED,
    IN _PersonID  INT UNSIGNED,
    IN _Name      VARCHAR(50),      -- NULL = keep
    IN _Surname   VARCHAR(50),      -- NULL = keep
    IN _BirthDate DATE,             -- NULL = keep
    IN _Sex       VARCHAR(1)        -- NULL = keep; '' | m | f
)
MyProc:BEGIN
    -- Change a person: a GUARDIAN (level full) for the child, or the person themself for the
    -- birth date and sex (an account's NAME is changed on the profile -- UserUpdateProfile --
    -- and copied here by PersonAccountSync; a child with an own account is renamed there too).
    -- A helper changes nothing (117302). The statutory fields of a CLUB'S member record are the
    -- club's (a correction request, task 10): this is the guardians' own record of the child.
    -- Codes: 117301 not yours | 117302 a helper | 117312 bad name or birth date.
    -- Sets: person { PersonID }.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myhasaccount TINYINT UNSIGNED DEFAULT 0;
    CALL `PersonAccessCheck`(_UserID, _PersonID, mylevel);
    IF mylevel = '' THEN
        SELECT 117301 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    IF (_Name IS NOT NULL AND TRIM(_Name) = '') OR (_BirthDate IS NOT NULL AND _BirthDate > CURDATE()) THEN
        SELECT 117312 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IF(p.`UserID` IS NULL, 0, 1) INTO myhasaccount FROM `Persons` p WHERE p.`PersonID` = _PersonID;
    UPDATE `Persons` SET
        `Name`      = IF(_Name IS NULL OR myhasaccount = 1, `Name`, LEFT(TRIM(_Name), 50)),
        `Surname`   = IF(_Surname IS NULL OR myhasaccount = 1, `Surname`, LEFT(TRIM(_Surname), 50)),
        `BirthDate` = IFNULL(_BirthDate, `BirthDate`),
        `Sex`       = IF(_Sex IS NULL, `Sex`, IF(_Sex IN ('m', 'f'), _Sex, ''))
        WHERE `PersonID` = _PersonID;
    -- task 18: a birth date decides who is a minor in the chats
    CALL `ChatRosterSyncPerson`(_PersonID);
    SELECT 'person' AS _set, _PersonID AS `PersonID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
