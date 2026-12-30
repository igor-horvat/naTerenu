USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerAdd`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _MemberID    INT UNSIGNED,      -- a member of the club, or
    IN _AdultUserID INT UNSIGNED,      -- an account the club knows (ClubPeopleFill), or neither: a person from outside
    IN _Name        VARCHAR(50),       -- from outside: the name and the surname
    IN _Surname     VARCHAR(50),
    IN _BirthDate   DATE,              -- from outside: needed (the age rule, the report); else only when the club does not know it
    IN _Sex         VARCHAR(1),        -- m | f | ''
    IN _Foreign     TINYINT UNSIGNED
)
MyProc:BEGIN
    -- THE BOARD ADDS A VOLUNTEER (PLAN §4.28 step 2; task 83): the president or the secretary -- a member, an account the club knows,
    -- or A PERSON FROM OUTSIDE (no account, no contact kept: the name, the birth date, the sex, the citizenship). A member or an account
    -- already on the list is the same row (VolunteerEnsure). Audited by the controller (volunteers.add).
    -- POST /clubs/:id/volunteers. Codes: 117001 | 118301 | 117401 | 117003 | 117004 | 118303 not a member / an account of this club |
    -- 118334 from outside: the name (2-50) and the birth date | 118339 the birth date (not in the future, not before 1900) or the sex
    -- | 117010. Sets: volunteer { VolunteerID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `VolunteerBoardAccess`(_UserID, _ClubID, 1, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF (_BirthDate IS NOT NULL AND (_BirthDate > mytoday OR _BirthDate < '1900-01-01')) OR IFNULL(_Sex, '') NOT IN ('', 'm', 'f') THEN
        SELECT 118339 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_MemberID, 0) > 0 THEN
        IF NOT EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID AND m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)) THEN
            SELECT 118303 AS exit_code; LEAVE MyProc;
        END IF;
    ELSEIF IFNULL(_AdultUserID, 0) > 0 THEN
        CALL `ClubPeopleFill`(_ClubID);
        IF NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = _AdultUserID) THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
            SELECT 118303 AS exit_code; LEAVE MyProc;
        END IF;
        DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
    ELSEIF CHAR_LENGTH(TRIM(IFNULL(_Name, ''))) < 2 OR _BirthDate IS NULL THEN
        SELECT 118334 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF IFNULL(_MemberID, 0) > 0 THEN
        CALL `VolunteerEnsure`(_ClubID, _MemberID, NULL, _BirthDate, NULLIF(IFNULL(_Sex, ''), ''), _Foreign, _UserID, mybyname, myid);
    ELSEIF IFNULL(_AdultUserID, 0) > 0 THEN
        CALL `VolunteerEnsure`(_ClubID, NULL, _AdultUserID, _BirthDate, NULLIF(IFNULL(_Sex, ''), ''), _Foreign, _UserID, mybyname, myid);
    ELSE
        INSERT INTO `Volunteers` (`ClubID`, `Kind`, `MemberID`, `UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `ForeignCitizen`, `AddedByUserID`, `AddedByName`)
            VALUES (_ClubID, 'outside', NULL, NULL, LEFT(TRIM(_Name), 50), LEFT(TRIM(IFNULL(_Surname, '')), 50), _BirthDate, IFNULL(_Sex, ''),
                    IF(_Foreign = 1, 1, 0), _UserID, IFNULL(mybyname, ''));
        SET myid = LAST_INSERT_ID();
    END IF;
    COMMIT;
    SELECT 'volunteer' AS _set, myid AS `VolunteerID`, _ClubID AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
