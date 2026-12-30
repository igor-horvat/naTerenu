USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerOptions`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerOptions`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Search VARCHAR(50)        -- part of a name (2+ characters); '' = the accounts only (the leader's picker)
)
MyProc:BEGIN
    -- WHOM THE BOARD MAY ADD OR NAME (PLAN §4.28 steps 1-2; task 83): the president or the secretary. Sets: people [the accounts the
    -- club knows -- ClubPeopleFill: a role, a guardian or a helper of a member, an adult member -- with their roles: the leader's picker
    -- and "Dodaj osobu"], members [the club's current members matching the search, at most 30, with the record's age: "Dodaj člana"].
    -- Names only, never a contact. GET /clubs/:id/volunteers/options?Search=. Codes: 117001 | 118301 | 117401.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mys VARCHAR(52) DEFAULT CONCAT('%', REPLACE(REPLACE(TRIM(IFNULL(_Search, '')), '%', ''), '_', ''), '%');
    CALL `VolunteerBoardAccess`(_UserID, _ClubID, 0, mycode, myboard, mymoney);
    IF mycode = 0 AND myboard = 0 THEN
        SET mycode = 118301;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPeopleFill`(_ClubID);
    SELECT 'people' AS _set, t.`UserID`, u.`Name`, u.`Surname`, t.`Roles`, t.`Guardian`, t.`Helper`, t.`Member`,
           IFNULL((SELECT v.`VolunteerID` FROM `Volunteers` v WHERE v.`ClubID` = _ClubID AND v.`UserID` = t.`UserID` LIMIT 1), 0) AS `VolunteerID`
        FROM `tmpClubPeople` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        ORDER BY u.`Surname`, u.`Name`;
    DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
    SELECT 'members' AS _set, m.`MemberID`, m.`Name`, m.`Surname`, m.`MemberNo`, TIMESTAMPDIFF(YEAR, m.`BirthDate`, mytoday) AS `Age`,
           IFNULL((SELECT v.`VolunteerID` FROM `Volunteers` v WHERE v.`ClubID` = _ClubID AND v.`MemberID` = m.`MemberID` LIMIT 1), 0) AS `VolunteerID`
        FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday) AND CHAR_LENGTH(TRIM(IFNULL(_Search, ''))) >= 2
          AND (CONCAT(m.`Name`, ' ', m.`Surname`) LIKE mys OR CONCAT(m.`Surname`, ' ', m.`Name`) LIKE mys)
        ORDER BY m.`Surname`, m.`Name` LIMIT 30;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
