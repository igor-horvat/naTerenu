USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerConfirmationGet`;
DELIMITER $$
CREATE PROCEDURE `VolunteerConfirmationGet`(
    IN _UserID         INT UNSIGNED,
    IN _ConfirmationID INT UNSIGNED
)
MyProc:BEGIN
    -- AN ISSUED CONFIRMATION, FOR ITS PDF (PLAN §4.28 step 8; Zakon o volonterstvu čl. 34(1)-(3); task 83): the president or the
    -- secretary, or the volunteer themself / a child's full guardian once it is issued. Everything comes from the snapshot taken at
    -- issuing (and the club's legal name, seat and OIB as they are). GET /volunteer-confirmations/:id.pdf.
    -- Codes: 118335 (a 403: no such issued confirmation for you). Sets: club, volunteer, confirmation.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myclub2, myvol, myconf INT UNSIGNED DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT c.`ConfirmationID`, c.`ClubID`, c.`VolunteerID`, c.`Status` INTO myconf, myclub, myvol, mystatus
        FROM `VolunteerConfirmations` c WHERE c.`ConfirmationID` = _ConfirmationID LIMIT 1;
    IF IFNULL(myconf, 0) = 0 OR mystatus <> 'issued' THEN
        SELECT 118335 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerBoardAccess`(_UserID, myclub, 0, mycode, myboard, mymoney);
    IF mycode <> 0 OR myboard = 0 THEN
        CALL `VolunteerActorLevel`(_UserID, myvol, mylevel, myclub2);
        IF mylevel NOT IN ('own', 'full') THEN
            SELECT 118335 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'volunteer' AS _set, v.`VolunteerID`, v.`Name`, v.`Surname`, DATE_FORMAT(IFNULL(m.`BirthDate`, v.`BirthDate`), '%Y-%m-%d') AS `BirthDate`
        FROM `Volunteers` v LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` WHERE v.`VolunteerID` = myvol;
    SELECT 'confirmation' AS _set, c.`ConfirmationID`, DATE_FORMAT(c.`FromDay`, '%Y-%m-%d') AS `FromDay`, DATE_FORMAT(c.`ToDay`, '%Y-%m-%d') AS `ToDay`,
           c.`Minutes`, c.`Actions`, c.`Training`, c.`SignerName`, c.`SignerRole`, c.`IssuedByName`,
           DATE_FORMAT(CONVERT_TZ(c.`IssuedAt`, 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS `IssuedOn`
        FROM `VolunteerConfirmations` c WHERE c.`ConfirmationID` = myconf;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
