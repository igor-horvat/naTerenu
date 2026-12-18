USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberClaimCodeCheck`;
DELIMITER $$
CREATE PROCEDURE `MemberClaimCodeCheck`(
    IN _UserID INT UNSIGNED,
    IN _Hash   CHAR(64)             -- the keyed hash of the code that was typed or scanned
)
MyProc:BEGIN
    -- THE CLAIM SCREEN'S FIRST STEP (PLAN §3.2 step 2: "the parent signs in, opens the code, checks
    -- the child's name and date of birth, and confirms"; task 10). The code is the letter's, so
    -- whoever holds it is shown the record's name and birth date to check -- and nothing else.
    -- A wrong, used or expired code is ONE answer (117548), which the API counts against the
    -- account and the address (the wrong-code throttle). Nothing is written.
    -- Codes: 117104 your e-mail is not verified | 117548 | 117541 left | 117009 the club is not
    --        active yet | 117003 | 117004.
    -- Sets: claim { ClubName, Name, Surname, BirthDate, CanSelf, CanGuardian, Claimed, Mine },
    --       matches [{ PersonID, Name, Surname, BirthDate }] (my children it may be; only for a
    --       record nobody claimed).
    DECLARE mymember, myclub INT UNSIGNED DEFAULT 0;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    IF NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _UserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL) THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`MemberID`, m.`ClubID`, m.`PersonID`, m.`LeftDate` INTO mymember, myclub, myperson, myleft FROM `ClubMembers` m
        WHERE IFNULL(_Hash, '') <> '' AND m.`ClaimCodeHash` = _Hash AND m.`ClaimCodeExpiresAt` > NOW() LIMIT 1;
    IF IFNULL(mymember, 0) = 0 THEN
        SELECT 117548 AS exit_code; LEAVE MyProc;
    END IF;
    IF myleft IS NOT NULL THEN
        SELECT 117541 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myperson IS NOT NULL THEN
        CALL `PersonAccessCheck`(_UserID, myperson, mylevel);
    END IF;
    SELECT 'claim' AS _set, c.`ShortName` AS `ClubName`, m.`Name`, m.`Surname`, m.`BirthDate`,
        IF(m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 16, 1, 0) AS `CanSelf`,
        IF(m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18, 1, 0) AS `CanGuardian`,
        IF((m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))), 1, 0) AS `Claimed`, IF(mylevel IN ('own', 'full'), 1, 0) AS `Mine`
        FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = mymember;
    SELECT 'matches' AS _set, p.`PersonID`, p.`Name`, p.`Surname`, p.`BirthDate`
        FROM `ClubMembers` m
        INNER JOIN `Guardians` g ON g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
            AND p.`Name` = m.`Name` AND p.`Surname` = m.`Surname` AND (m.`BirthDate` IS NULL OR p.`BirthDate` <=> m.`BirthDate`)
        WHERE m.`MemberID` = mymember AND m.`PersonID` IS NULL
          AND NOT EXISTS (SELECT 1 FROM `ClubMembers` o WHERE o.`ClubID` = m.`ClubID` AND o.`PersonID` = p.`PersonID`)
        ORDER BY p.`PersonID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
