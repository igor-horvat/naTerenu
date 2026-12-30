USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerEnsure`;
DELIMITER $$
CREATE PROCEDURE `VolunteerEnsure`(
    IN  _ClubID      INT UNSIGNED,
    IN  _MemberID    INT UNSIGNED,     -- a member of the club (Kind member), else NULL / 0
    IN  _UserID      INT UNSIGNED,     -- an account the club knows that is not a member (Kind adult), else NULL / 0
    IN  _BirthDate   DATE,             -- what the sign-up asked when the club did not know it (NULL = not asked)
    IN  _Sex         VARCHAR(1),       -- m | f | '' (not stated) | NULL (not asked)
    IN  _Foreign     TINYINT,          -- 1 | 0 | NULL (not asked)
    IN  _ByUserID    INT UNSIGNED,
    IN  _ByName      VARCHAR(101),
    OUT _VolunteerID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S ONE ROW FOR A PERSON WHO VOLUNTEERS (PLAN §4.28 step 2; task 83): found by the member record or the account, made the
    -- first time (the name copied from the record or the account). What the sign-up asked fills only what the row does not hold yet,
    -- and a member's own record keeps winning for the birth date and the sex (it is the club's data, corrected in Članovi); the
    -- citizenship is the latest answer. MUST BE CALLED INSIDE THE CALLER'S TRANSACTION, after the caller checked who may.
    -- Internal; selects nothing.
    DECLARE myname, mysurname VARCHAR(50) DEFAULT '';
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mysex VARCHAR(1) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _VolunteerID = 0;
    IF IFNULL(_MemberID, 0) > 0 THEN
        SELECT v.`VolunteerID` INTO _VolunteerID FROM `Volunteers` v WHERE v.`ClubID` = _ClubID AND v.`MemberID` = _MemberID LIMIT 1 FOR UPDATE;
        IF IFNULL(_VolunteerID, 0) = 0 THEN
            SELECT LEFT(m.`Name`, 50), LEFT(m.`Surname`, 50), m.`BirthDate`, m.`Sex` INTO myname, mysurname, mybirth, mysex
                FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID AND m.`ClubID` = _ClubID LIMIT 1;
            INSERT INTO `Volunteers` (`ClubID`, `Kind`, `MemberID`, `UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `ForeignCitizen`, `AddedByUserID`, `AddedByName`)
                VALUES (_ClubID, 'member', _MemberID, NULL, IFNULL(myname, ''), IFNULL(mysurname, ''), IFNULL(mybirth, _BirthDate),
                        IF(IFNULL(mysex, '') <> '', mysex, IFNULL(_Sex, '')), IFNULL(_Foreign, 0), _ByUserID, IFNULL(_ByName, ''));
            SET _VolunteerID = LAST_INSERT_ID();
            LEAVE MyProc;
        END IF;
    ELSEIF IFNULL(_UserID, 0) > 0 THEN
        SELECT v.`VolunteerID` INTO _VolunteerID FROM `Volunteers` v WHERE v.`ClubID` = _ClubID AND v.`UserID` = _UserID LIMIT 1 FOR UPDATE;
        IF IFNULL(_VolunteerID, 0) = 0 THEN
            SELECT LEFT(u.`Name`, 50), LEFT(u.`Surname`, 50) INTO myname, mysurname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
            SELECT p.`BirthDate`, p.`Sex` INTO mybirth, mysex FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1;
            INSERT INTO `Volunteers` (`ClubID`, `Kind`, `MemberID`, `UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `ForeignCitizen`, `AddedByUserID`, `AddedByName`)
                VALUES (_ClubID, 'adult', NULL, _UserID, IFNULL(myname, ''), IFNULL(mysurname, ''), IFNULL(mybirth, _BirthDate),
                        IF(IFNULL(mysex, '') <> '', mysex, IFNULL(_Sex, '')), IFNULL(_Foreign, 0), _ByUserID, IFNULL(_ByName, ''));
            SET _VolunteerID = LAST_INSERT_ID();
            LEAVE MyProc;
        END IF;
    ELSE
        LEAVE MyProc;
    END IF;
    UPDATE `Volunteers` v SET
        v.`BirthDate` = IF(v.`BirthDate` IS NULL, _BirthDate, v.`BirthDate`),
        v.`Sex` = IF(v.`Sex` = '' AND _Sex IS NOT NULL, _Sex, v.`Sex`),
        v.`ForeignCitizen` = IF(_Foreign IS NULL, v.`ForeignCitizen`, IF(_Foreign = 1, 1, 0)),
        v.`ChangedAt` = IF(_BirthDate IS NOT NULL OR _Sex IS NOT NULL OR _Foreign IS NOT NULL, UTC_TIMESTAMP(), v.`ChangedAt`)
        WHERE v.`VolunteerID` = _VolunteerID;
END $$

DELIMITER ;
