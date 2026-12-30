USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyAccess`;
DELIMITER $$
CREATE PROCEDURE `AssemblyAccess`(
    IN  _UserID INT UNSIGNED,
    IN  _VoteID INT UNSIGNED,          -- the session (Votes.Mode 'session')
    OUT _ClubID INT UNSIGNED,
    OUT _Code   INT,                   -- 0 | 118267 no such session for you (a 403)
    OUT _Board  TINYINT UNSIGNED,      -- the board (president, treasurer, secretary): reads the whole session
    OUT _Enter  TINYINT UNSIGNED,      -- the president or the secretary: the call, the officers, proxies, postponing, the minutes' lock
    OUT _Desk   TINYINT UNSIGNED,      -- THE DESK: the president, the secretary, and the session's chair and recorder (their own
                                       -- accounts): attendance, rounds, paper, the end, the minutes' text
    OUT _Role   VARCHAR(12)            -- president | secretary | treasurer | chair | recorder
)
MyProc:BEGIN
    -- WHO WORKS A SESSION ON THE CLUB'S SIDE (task 82; PLAN §4.27). THE ONE RULE of the Assembly* procs of the desk: VoteBoardAccess
    -- for the board, then the chair's and the recorder's own accounts (AssemblyOfficersSet names them; a member of the roll whose
    -- person has the account). Anybody else, and anything that is not a session: 118267. Internal: selects nothing.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myofficer VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0; SET _Code = 118267; SET _Board = 0; SET _Enter = 0; SET _Desk = 0; SET _Role = '';
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Mode` = 'session' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    SELECT IF(a.`ChairMemberID` = m.`MemberID`, 'chair', 'recorder') INTO myofficer
        FROM `Assemblies` a
        INNER JOIN `ClubMembers` m ON m.`MemberID` IN (a.`ChairMemberID`, a.`RecorderMemberID`)
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE a.`VoteID` = _VoteID AND p.`UserID` = _UserID AND IFNULL(_UserID, 0) > 0
        ORDER BY (a.`ChairMemberID` = m.`MemberID`) DESC LIMIT 1;
    IF mycode = 0 THEN
        SET _ClubID = myclub; SET _Code = 0; SET _Board = 1; SET _Enter = myenter; SET _Role = myrole;
        SET _Desk = IF(myenter = 1 OR IFNULL(myofficer, '') <> '', 1, 0);
    ELSEIF IFNULL(myofficer, '') <> '' THEN
        SET _ClubID = myclub; SET _Code = 0; SET _Desk = 1; SET _Role = myofficer;
    END IF;
END $$

DELIMITER ;
