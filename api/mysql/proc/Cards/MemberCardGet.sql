USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCardGet`;
DELIMITER $$
CREATE PROCEDURE `MemberCardGet`(
    IN _UserID  INT UNSIGNED,
    IN _CardID  INT UNSIGNED
)
MyProc:BEGIN
    -- ONE PRINTED CARD, TO PRINT IT (PLAN §4.23 step 3; task 78: GET /cards/:id/pdf). WHO: as MemberCardCancel -- own or
    -- full (118187 for a helper), or the board; anybody else 118186. Only an ACTIVE printed card (118189 cancelled; an app
    -- card is not printed: 118186). What the paper carries is little on purpose: the first name and the surname's first
    -- letter, the club, the groups, the season, the card's number -- no member number, no birth date, no OIB, nothing about
    -- health or money; its QR is the card's Ref and a MAC (cardRules.ts printCode), which opens nothing.
    -- Sets: card { CardID, MemberID, ClubID, Ref, SecretEnc, PrintNo, IssuedAt }, member { Name, Surname, Groups, Season },
    -- club { ShortName, Name }.
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleft TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mykind, mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT k.`MemberID`, k.`Kind`, k.`Status` INTO mymember, mykind, mystatus FROM `MemberCards` k WHERE k.`CardID` = _CardID LIMIT 1;
    CALL `MemberCardAccess`(_UserID, mymember, myclub, mylevel, myboard, myleft);
    IF IFNULL(mymember, 0) = 0 OR myclub = 0 OR (mylevel = '' AND myboard = 0) OR mykind <> 'print' THEN
        SELECT 118186 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel NOT IN ('own', 'full') AND myboard = 0 THEN
        SELECT 118187 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'active' THEN
        SELECT 118189 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'card' AS _set, k.`CardID`, k.`MemberID`, k.`ClubID`, k.`Ref`, k.`SecretEnc`, k.`PrintNo`, DATE_FORMAT(k.`IssuedAt`, '%Y-%m-%d') AS `IssuedAt`
        FROM `MemberCards` k WHERE k.`CardID` = _CardID;
    SELECT 'member' AS _set, m.`Name`, m.`Surname`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`FromDate` <= CURDATE() AND (mg.`ToDate` IS NULL OR mg.`ToDate` > CURDATE())), '') AS `Groups`,
        IFNULL((SELECT s.`Name` FROM `Seasons` s WHERE s.`ClubID` = m.`ClubID` AND s.`IsCurrent` = 1 LIMIT 1), '') AS `Season`
        FROM `ClubMembers` m WHERE m.`MemberID` = mymember;
    SELECT 'club' AS _set, c.`ShortName`, c.`LegalName` AS `Name` FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
