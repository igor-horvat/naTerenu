USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMembersForMembers`;
DELIMITER $$
CREATE PROCEDURE `ClubMembersForMembers`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE MEMBERS LIST FOR MEMBERS (PLAN §4.2 step 3, §9 question 11 -- the plan's recommendation,
    -- which the lawyer still confirms): the law opens the list to all members (čl. 12(5)); AZOP
    -- wants consent for publishing it online. So:
    --   * WHO ASKS: a member of this club OF FULL AGE, for themself -- the caller's OWN member
    --     record (MemberAccessCheck must answer 'own'; a guardian of a minor member does not get
    --     the list), not left, with a birth date that says 18 or more. Otherwise 117513.
    --   * THE CLUB'S SWITCH "members see the list" (Clubs.MembersSeeList, default OFF):
    --       on   the NAMES AND CATEGORIES of the club's current members OF FULL AGE -- no number,
    --            no OIB, no date, no address, no contact, and never a minor;
    --       off  no rows: the app says "Popis članova dostupan je na uvid kod tajnika".
    -- No club role is involved: this is the members' side. The list is never on the site.
    -- Codes: 117501 you are not a member there | 117513 only members of full age.
    -- Sets: list { ClubID, ClubName, Open }, members (only when Open = 1).
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myopen TINYINT UNSIGNED DEFAULT 0;
    SELECT m.`MemberID`, m.`BirthDate` INTO mymember, mybirth
        FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE m.`ClubID` = _ClubID AND p.`UserID` = _UserID AND m.`LeftDate` IS NULL
        ORDER BY m.`MemberID` LIMIT 1;
    IF IFNULL(mymember, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberAccessCheck`(_UserID, mymember, mylevel, myclub);
    IF mylevel <> 'own' OR myclub <> _ClubID
       OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID AND c.`Status` IN ('active', 'paused')) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mybirth IS NULL OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) < 18 THEN
        SELECT 117513 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`MembersSeeList` INTO myopen FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'list' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, myopen AS `Open` FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'members' AS _set, m.`Name`, m.`Surname`, m.`Category`
        FROM `ClubMembers` m
        WHERE myopen = 1 AND m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL
          AND m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 18
        ORDER BY m.`Surname`, m.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
