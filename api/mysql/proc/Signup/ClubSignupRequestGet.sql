USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupRequestGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupRequestGet`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE SIGN-UP REQUEST WITH EVERYTHING THE FORM CARRIED (PLAN §3.3; task 11): the president or
    -- the secretary of the request's club (the club comes from the row). The OIB as ciphertext:
    -- the API opens it for these two roles only. `SameOibMemberID` / `SameNameMembers` warn that
    -- the person may already be on the members list (the approval refuses a duplicate OIB).
    -- Codes: 117572 no such request of a club of yours | 117002.
    -- Sets: request (one row), groups [{ GroupID, Name, Sport, BornFrom, BornTo, TakesNewMembers }]
    --       (the current season's active groups: the secretary may approve into any of them).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT r.`ClubID` INTO myclub FROM `SignupRequests` r WHERE r.`RequestID` = _RequestID LIMIT 1;
    CALL `ClubAccessGet`(IFNULL(myclub, 0), _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(myclub, 0) = 0 OR myrole = 0 THEN
        SELECT 117572 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'request' AS _set, r.`RequestID`, r.`ClubID`, r.`Who`, r.`Relation`, r.`Name`, r.`Surname`, r.`BirthDate`, r.`Sex`, r.`OibEnc`,
        r.`Address`, r.`PostalCode`, r.`City`, r.`GroupID`, IFNULL(g.`Name`, '') AS `GroupName`, r.`ByName`,
        IFNULL(u.`Email`, '') AS `ByEmail`, r.`Phone`, r.`Contacts`, r.`Answers`, r.`Consents`, r.`Note`, r.`Status`,
        r.`Question`, r.`QuestionAt`, r.`QuestionByName`, r.`Answer`, r.`AnswerAt`, r.`DecidedByName`, r.`DecideReason`, r.`DecidedAt`,
        r.`MemberID`, r.`CreatedAt`, IF(r.`PersonID` IS NULL, 0, 1) AS `KnownPerson`,
        (SELECT m.`MemberID` FROM `ClubMembers` m WHERE r.`OibHash` IS NOT NULL AND m.`ClubID` = r.`ClubID` AND m.`OibHash` = r.`OibHash`
            AND (r.`MemberID` IS NULL OR m.`MemberID` <> r.`MemberID`) LIMIT 1) AS `SameOibMemberID`,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = r.`ClubID` AND m.`Name` = r.`Name` AND m.`Surname` = r.`Surname`
            AND m.`BirthDate` <=> r.`BirthDate` AND (r.`MemberID` IS NULL OR m.`MemberID` <> r.`MemberID`)) AS `SameNameMembers`
        FROM `SignupRequests` r
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = r.`GroupID`
        LEFT JOIN `Users` u ON u.`UserID` = r.`ByUserID` AND u.`DeletedAt` IS NULL
        WHERE r.`RequestID` = _RequestID;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, sc.`Sport`, g.`BornFrom`, g.`BornTo`, g.`TakesNewMembers`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        INNER JOIN `Sections` sc ON sc.`SectionID` = g.`SectionID`
        WHERE g.`ClubID` = myclub AND g.`Active` = 1
        ORDER BY sc.`Sport`, g.`BornFrom` DESC, g.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
