USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubConsentsOverview`;
DELIMITER $$
CREATE PROCEDURE `ClubConsentsOverview`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED      -- 0 = every current member; > 0 = the members now in that group
)
MyProc:BEGIN
    -- THE BOARD'S CONSENTS OVERVIEW (PLAN §2.1 the secretary's "consents overview"; task 11): per
    -- group, who has which consent and what is missing. The president or the secretary. The current
    -- members (not left), each with the NEWEST row of every purpose (no row = never answered).
    -- `CanSign` = somebody can sign for the record now (a guardian of a minor, or an adult member
    -- with an own account): a record nobody claimed cannot have a consent yet.
    -- The API pivots the two sets and counts what is missing (signupRules.ts).
    -- Codes: 117001 | 117002 | 117505 not a group of this club.
    -- Sets: form { Purposes }, groups [{ GroupID, Name }], members [{ MemberID, MemberNo, Name,
    --       Surname, BirthDate, Groups, CanSign }], current [{ MemberID, Purpose, Given, TextVersion,
    --       SignedAt, SignedByName }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_GroupID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID AND g.`ClubID` = _ClubID) THEN
        SELECT 117505 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'form' AS _set, IFNULL((SELECT f.`ConsentPurposes` FROM `SignupForms` f WHERE f.`ClubID` = _ClubID),
        'photos_internal,public_web,social_media,live_stream,recording_archive,results_names') AS `Purposes`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name` FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1 ORDER BY g.`BornFrom` DESC, g.`Name`;
    SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
        IF(m.`PersonID` IS NOT NULL AND (
              (m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18
                  AND EXISTS (SELECT 1 FROM `Guardians` gd WHERE gd.`ChildPersonID` = m.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'))
              OR ((m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 18)
                  AND EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL))), 1, 0) AS `CanSign`
        FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL
          AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL))
        ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    SELECT 'current' AS _set, k.`MemberID`, k.`Purpose`, k.`Given`, k.`TextVersion`, k.`SignedAt`, k.`SignedByName`
        FROM `MemberConsents` k
        INNER JOIN (SELECT MAX(o.`ConsentID`) AS `ConsentID` FROM `MemberConsents` o WHERE o.`ClubID` = _ClubID GROUP BY o.`MemberID`, o.`Purpose`) n
            ON n.`ConsentID` = k.`ConsentID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID` AND m.`LeftDate` IS NULL
        WHERE k.`ClubID` = _ClubID
          AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = k.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL))
        ORDER BY k.`MemberID`, k.`Purpose`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
