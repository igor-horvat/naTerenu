USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatStandingGet`;
DELIMITER $$
CREATE PROCEDURE `ChatStandingGet`(
    IN  _ClubID    INT UNSIGNED,
    IN  _UserID    INT UNSIGNED,
    OUT _Staff     TINYINT UNSIGNED,   -- an active club role
    OUT _Board     TINYINT UNSIGNED,   -- president, treasurer or secretary
    OUT _Player    TINYINT UNSIGNED,   -- their own active member record, 16+ by its birth date
    OUT _Parent    TINYINT UNSIGNED,   -- a FULL guardian of an active member (a helper is not)
    OUT _Minor     TINYINT UNSIGNED    -- the account is a minor's (ChatUserMinor)
)
MyProc:BEGIN
    -- WHAT A PERSON IS IN A CLUB'S CHAT (task 18; chatRules.ts chatStanding is its twin): the same standings ChatRosterSync
    -- keeps people by. Nothing at all = not in the club's chat (a helper, a stranger, an erased account). Internal, OUT only.
    DECLARE myu16 TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Staff = 0, _Board = 0, _Player = 0, _Parent = 0, _Minor = 0;
    IF NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _UserID AND u.`DeletedAt` IS NULL) THEN
        LEAVE MyProc;
    END IF;
    -- the roles through the one role rule
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET _Staff = myrole, _Board = IF(mypres = 1 OR mytreas = 1 OR mysec = 1, 1, 0);
    SELECT IF(COUNT(*) > 0, 1, 0) INTO _Player
        FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` = _UserID
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
          AND m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= CURDATE() - INTERVAL 16 YEAR;
    SELECT IF(COUNT(*) > 0, 1, 0) INTO _Parent
        FROM `ClubMembers` m
        INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = m.`PersonID` AND gd.`AdultUserID` = _UserID AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    CALL `ChatUserMinor`(_UserID, _Minor, myu16);
    SET _Staff = IFNULL(_Staff, 0), _Board = IFNULL(_Board, 0), _Player = IFNULL(_Player, 0), _Parent = IFNULL(_Parent, 0);
END $$

DELIMITER ;
