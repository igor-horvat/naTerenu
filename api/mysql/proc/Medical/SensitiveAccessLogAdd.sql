USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SensitiveAccessLogAdd`;
DELIMITER $$
CREATE PROCEDURE `SensitiveAccessLogAdd`(
    IN _ClubID    INT UNSIGNED,
    IN _UserID    INT UNSIGNED,     -- who (the token's user)
    IN _Role      VARCHAR(20),      -- the role that gave the access now: president | secretary | coach
    IN _Kind      VARCHAR(12),      -- medical | background
    IN _Action    VARCHAR(10),      -- list | view | create | change | delete | export
    IN _Context   VARCHAR(12),      -- roster | occurrence | list | member | check | export | person | ban (task 21)
    IN _GroupID   INT UNSIGNED,     -- a roster's group (NULL otherwise)
    IN _EventID   INT UNSIGNED,     -- an occurrence's event (NULL otherwise)
    IN _OccurDate DATE,             -- the occurrence's original day (NULL otherwise)
    IN _Session   CHAR(36)          -- the token's jti: the app comes from UserSessions.AppName
)
MyProc:BEGIN
    -- THE ONE WRITER OF THE SENSITIVE-DATA LOG (PLAN §5.8; task 20). EVERY proc that returns or changes a MedicalChecks
    -- row (task 21: BackgroundChecks, ChildWorkBans) calls it IN THE SAME CALL, after its access check and before it
    -- answers, with the members whose data it returns or changes in tmpSensSubjects -- and (task 21, criminal-record data)
    -- the PERSONS in tmpSensPersons (SensitiveSubjectsReset first). So no route can read without a trace:
    -- bin/CheckSensitiveProcs.sh fails on a proc that touches those tables and does not call this.
    --   * THE CALLER'S OWN RECORD AND THEIR OWN CHILDREN (a full guardian's) ARE DROPPED from the subjects: a parent's
    --     look at their own child is not logged; a coach who is a father is not logged for his son. THE CALLER'S OWN PERSON
    --     is dropped from tmpSensPersons too (the president opening a list that holds their own check).
    --   * NOTHING LEFT -> NO ROW (an empty list, or only the caller's own family, reveals nobody else's data).
    --   * ONE ROW PER CALL: a list opened is one row, its members its subjects (PLAN §5.8 "logged once per list opened").
    -- APPEND-ONLY: this is the only INSERT into SensitiveAccessLog / SensitiveAccessSubjects; nothing updates or deletes
    -- them except AdminUserErase, which anonymises the actor. Internal: no result set, no transaction of its own (it
    -- runs inside the caller's, so a refused write logs nothing).
    DECLARE mycount INT DEFAULT 0;
    DECLARE mylog INT UNSIGNED DEFAULT 0;
    DECLARE myapp VARCHAR(10) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mypersons INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CREATE TEMPORARY TABLE IF NOT EXISTS `tmpSensSubjects` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    CREATE TEMPORARY TABLE IF NOT EXISTS `tmpSensPersons` (`PersonID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    -- persons (task 21): only existing ones, never the caller's own
    DELETE s FROM `tmpSensPersons` s LEFT JOIN `Persons` p ON p.`PersonID` = s.`PersonID`
        WHERE p.`PersonID` IS NULL OR p.`UserID` <=> _UserID;
    -- only this club's members
    DELETE s FROM `tmpSensSubjects` s LEFT JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        WHERE m.`MemberID` IS NULL OR m.`ClubID` <> _ClubID;
    -- the caller's own record and the children they are a FULL guardian of (MemberAccessCheck's own / full)
    DELETE s FROM `tmpSensSubjects` s
        INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE p.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full');
    SELECT COUNT(*) INTO mycount FROM `tmpSensSubjects`;
    SELECT COUNT(*) INTO mypersons FROM `tmpSensPersons`;
    SET mycount = mycount + mypersons;
    IF mycount = 0 THEN
        LEAVE MyProc;
    END IF;
    SET myapp = IFNULL((SELECT LEFT(IFNULL(us.`AppName`, ''), 10) FROM `UserSessions` us WHERE us.`Jti` = IFNULL(_Session, '') LIMIT 1), '');
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    INSERT INTO `SensitiveAccessLog` (`ClubID`, `ByUserID`, `ByName`, `ByRole`, `Kind`, `Action`, `Context`, `GroupID`, `EventID`, `OccurDate`, `Subjects`, `App`)
        VALUES (_ClubID, _UserID, myname, _Role, _Kind, _Action, _Context, NULLIF(_GroupID, 0), NULLIF(_EventID, 0), _OccurDate, LEAST(mycount, 65535), myapp);
    SET mylog = LAST_INSERT_ID();
    INSERT INTO `SensitiveAccessSubjects` (`LogID`, `MemberID`, `PersonID`)
        SELECT mylog, s.`MemberID`, m.`PersonID` FROM `tmpSensSubjects` s INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`;
    INSERT INTO `SensitiveAccessSubjects` (`LogID`, `MemberID`, `PersonID`)
        SELECT mylog, NULL, s.`PersonID` FROM `tmpSensPersons` s;
END $$

DELIMITER ;
