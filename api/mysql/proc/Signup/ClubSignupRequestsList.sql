USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupRequestsList`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupRequestsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Status VARCHAR(10)       -- open (default) | approved | refused | withdrawn | all
)
MyProc:BEGIN
    -- THE CLUB'S SIGN-UP REQUESTS (PLAN §3.3 step 4; task 11; the console's "Upisi" and "Klub" mode
    -- in the app): the president or the secretary. The list carries no OIB (only whether one was
    -- typed); one request with everything is ClubSignupRequestGet.
    -- Codes: 117001 | 117002.
    -- Sets: requests [{ RequestID, Who, Name, Surname, BirthDate, GroupID, GroupName, ByName, Status,
    --       HasOib, HasQuestion, HasAnswer, CreatedAt, DecidedAt, DecidedByName, DecideReason,
    --       MemberID }], summary { Open }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mywant VARCHAR(10) DEFAULT IFNULL(NULLIF(TRIM(IFNULL(_Status, '')), ''), 'open');
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'requests' AS _set, r.`RequestID`, r.`Who`, r.`Name`, r.`Surname`, r.`BirthDate`, r.`GroupID`, IFNULL(g.`Name`, '') AS `GroupName`,
        r.`ByName`, r.`Status`, IF(r.`OibHash` IS NULL, 0, 1) AS `HasOib`, IF(r.`Question` = '', 0, 1) AS `HasQuestion`,
        IF(r.`AnswerAt` IS NOT NULL AND (r.`QuestionAt` IS NULL OR r.`AnswerAt` >= r.`QuestionAt`), 1, 0) AS `HasAnswer`,
        r.`CreatedAt`, r.`DecidedAt`, r.`DecidedByName`, r.`DecideReason`, r.`MemberID`
        FROM `SignupRequests` r LEFT JOIN `ClubGroups` g ON g.`GroupID` = r.`GroupID`
        WHERE r.`ClubID` = _ClubID AND (mywant = 'all' OR r.`Status` = mywant)
        ORDER BY FIELD(r.`Status`, 'open') DESC, r.`RequestID` DESC LIMIT 500;
    SELECT 'summary' AS _set, (SELECT COUNT(*) FROM `SignupRequests` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'open') AS `Open`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
