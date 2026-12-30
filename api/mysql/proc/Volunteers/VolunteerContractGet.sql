USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerContractGet`;
DELIMITER $$
CREATE PROCEDURE `VolunteerContractGet`(
    IN _UserID   INT UNSIGNED,
    IN _SignupID INT UNSIGNED
)
MyProc:BEGIN
    -- WHAT THE CONTRACT SAYS, AND ITS SIGNED SCAN (PLAN §4.28 step 5; Zakon o volonterstvu čl. 26(3), 27; task 83): for the PDF to sign
    -- (contractPdf.ts) and the download of the scan. Who: the president or the secretary; the volunteer themself and a child's full
    -- guardian (own / full: it is their contract) -- never a helper, the leader or the treasurer.
    -- Sets: my { Board }, club [the club's legal name, seat, address, OIB, the president who represents it], volunteer [the name, the
    -- birth date, a minor on the action's first day, the citizenship, a member's address (others write it by hand)], action [the action and its facts], signup [Reasons, the scan's
    -- key, name, type, the day it was signed]. GET /volunteer-signups/:id/contract.pdf, /contract-file.
    -- Codes: 118321 (a 403).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myvol, myaction INT UNSIGNED DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub2 INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT s.`ClubID`, s.`VolunteerID`, s.`ActionID` INTO myclub, myvol, myaction FROM `VolunteerSignups` s WHERE s.`SignupID` = _SignupID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerBoardAccess`(_UserID, myclub, 0, mycode, myboard, mymoney);
    IF mycode <> 0 OR myboard = 0 THEN
        SET myboard = 0;
        CALL `VolunteerActorLevel`(_UserID, myvol, mylevel, myclub2);
        IF mylevel NOT IN ('own', 'full') THEN
            SELECT 118321 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `VolunteerSignupFill`(0, myvol, 0);
    SELECT 'my' AS _set, myboard AS `Board`;
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`,
           IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
                   WHERE r.`ClubID` = c.`ClubID` AND r.`Role` = 'president' AND r.`Active` = 1 ORDER BY r.`ClubRoleID` LIMIT 1), '') AS `PresidentName`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'volunteer' AS _set, v.`VolunteerID`, v.`Kind`, v.`Name`, v.`Surname`, DATE_FORMAT(IFNULL(m.`BirthDate`, v.`BirthDate`), '%Y-%m-%d') AS `BirthDate`,
           IF(IFNULL(m.`BirthDate`, v.`BirthDate`) IS NULL OR TIMESTAMPDIFF(YEAR, IFNULL(m.`BirthDate`, v.`BirthDate`), GREATEST(a.`StartsOn`, mytoday)) < 18, 1, 0) AS `Minor`,
           v.`ForeignCitizen`, IFNULL(m.`Address`, '') AS `Address`, IFNULL(m.`PostalCode`, '') AS `PostalCode`, IFNULL(m.`City`, '') AS `City`
        FROM `Volunteers` v LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = myaction
        WHERE v.`VolunteerID` = myvol;
    SELECT 'action' AS _set, a.`ActionID`, a.`Title`, a.`What`, a.`Expected`, a.`Place`, DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`,
           TIME_FORMAT(a.`StartTime`, '%H:%i') AS `StartTime`, DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, TIME_FORMAT(a.`EndTime`, '%H:%i') AS `EndTime`,
           a.`LongTerm`, a.`WithChildren`, a.`Abroad`, a.`AbroadRegion`, a.`HigherRisk`, a.`Educational`, a.`EduBasis`, a.`LeaderName`
        FROM `VolunteerActions` a WHERE a.`ActionID` = myaction;
    SELECT 'signup' AS _set, t.`SignupID`, t.`Status`, t.`Reasons`, s.`ContractS3Key`, s.`ContractName`, s.`ContractType`, s.`ContractSize`,
           DATE_FORMAT(s.`ContractSignedOn`, '%Y-%m-%d') AS `ContractSignedOn`
        FROM `tmpVolSignups` t INNER JOIN `VolunteerSignups` s ON s.`SignupID` = t.`SignupID` WHERE t.`SignupID` = _SignupID;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolSignups`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
