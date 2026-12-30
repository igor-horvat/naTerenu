USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerSave`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerSave`(
    IN _UserID         INT UNSIGNED,
    IN _VolunteerID    INT UNSIGNED,
    IN _Name           VARCHAR(50),       -- from outside only (NULL = unchanged)
    IN _Surname        VARCHAR(50),
    IN _BirthDate      DATE,              -- NULL = unchanged; a member's record keeps winning where it has one
    IN _Sex            VARCHAR(1),        -- m | f | '' | NULL = unchanged
    IN _Foreign        TINYINT,           -- 1 | 0 | NULL = unchanged
    IN _PaperConsentOn DATE,              -- the day the parent's signed paper came; NULL = unchanged
    IN _ClearPaper     TINYINT UNSIGNED   -- 1 = take the paper consent away (the parent withdrew it)
)
MyProc:BEGIN
    -- THE BOARD CORRECTS A VOLUNTEER'S DATA, OR RECORDS A PARENT'S SIGNED PAPER CONSENT (PLAN §4.28 step 3; Zakon o volonterstvu čl.
    -- 12(1), 13(2); task 83): the president or the secretary. The paper consent only for a volunteer under 18 today, its day not in the
    -- future. Audited by the controller (volunteers.save; the day, never a name).
    -- PUT /volunteers/:id. Codes: 118303 | 118301 | 117401 | 117003 | 117004 | 118339 | 118340 the paper consent | 117010.
    -- Sets: volunteer { VolunteerID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT v.`ClubID`, v.`Kind`, IFNULL(m.`BirthDate`, IFNULL(_BirthDate, v.`BirthDate`)) INTO myclub, mykind, mybirth
        FROM `Volunteers` v LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118303 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerBoardAccess`(_UserID, myclub, 1, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118303, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF (_BirthDate IS NOT NULL AND (_BirthDate > mytoday OR _BirthDate < '1900-01-01')) OR (_Sex IS NOT NULL AND _Sex NOT IN ('', 'm', 'f'))
       OR (mykind = 'outside' AND _Name IS NOT NULL AND CHAR_LENGTH(TRIM(_Name)) < 2) THEN
        SELECT 118339 AS exit_code; LEAVE MyProc;
    END IF;
    IF _PaperConsentOn IS NOT NULL AND (_PaperConsentOn > mytoday OR _PaperConsentOn < mytoday - INTERVAL 3 YEAR OR mybirth IS NULL
                                        OR mybirth <= mytoday - INTERVAL 18 YEAR) THEN
        SELECT 118340 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    UPDATE `Volunteers` v SET
        v.`Name` = IF(mykind = 'outside' AND _Name IS NOT NULL, LEFT(TRIM(_Name), 50), v.`Name`),
        v.`Surname` = IF(mykind = 'outside' AND _Surname IS NOT NULL, LEFT(TRIM(_Surname), 50), v.`Surname`),
        v.`BirthDate` = IFNULL(_BirthDate, v.`BirthDate`),
        v.`Sex` = IFNULL(_Sex, v.`Sex`),
        v.`ForeignCitizen` = IF(_Foreign IS NULL, v.`ForeignCitizen`, IF(_Foreign = 1, 1, 0)),
        v.`PaperConsentOn` = IF(IFNULL(_ClearPaper, 0) = 1, NULL, IFNULL(_PaperConsentOn, v.`PaperConsentOn`)),
        v.`PaperConsentByUserID` = IF(IFNULL(_ClearPaper, 0) = 1, NULL, IF(_PaperConsentOn IS NULL, v.`PaperConsentByUserID`, _UserID)),
        v.`PaperConsentByName` = IF(IFNULL(_ClearPaper, 0) = 1, '', IF(_PaperConsentOn IS NULL, v.`PaperConsentByName`, IFNULL(mybyname, ''))),
        v.`ChangedAt` = UTC_TIMESTAMP()
        WHERE v.`VolunteerID` = _VolunteerID;
    COMMIT;
    SELECT 'volunteer' AS _set, _VolunteerID AS `VolunteerID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
