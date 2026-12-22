USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLessonsList`;
DELIMITER $$
CREATE PROCEDURE `ClubLessonsList`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _From        DATE,               -- Zagreb's days, inclusive, at most 93
    IN _To          DATE,
    IN _CoachUserID INT UNSIGNED        -- 0 = every coach (the board); a coach always sees only their own
)
MyProc:BEGIN
    -- THE CLUB'S PRIVATE LESSONS (PLAN §4.19 step 8; task 72): the console's list and the coach's. The board (president, treasurer,
    -- secretary) every coach's, or one; a coach only their own. Each lesson with its players, what each owes and the mark.
    -- Codes: 117001 | 117002 | 118035-118037 | 118087 the days.
    -- Sets: lessons { LessonID, CoachUserID, CoachName, TypeName, Minutes, MaxPlayers, PlaceName, StartLocal, EndLocal, Status,
    --       CancelReason }, players { LessonID, LessonPlayerID, MemberID, ForName, Status, Outcome, PackID, PriceCents, BillCents,
    --       CancelLate, Source }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mycoachid INT UNSIGNED DEFAULT IFNULL(_CoachUserID, 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        IF mycoach = 0 THEN
            SELECT 117002 AS exit_code; LEAVE MyProc;
        END IF;
        SET mycoachid = _UserID;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 93 THEN
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'lessons' AS _set, l.`LessonID`, l.`CoachUserID`, l.`CoachName`, l.`TypeName`, l.`Minutes`, l.`MaxPlayers`, IFNULL(p.`Name`, '') AS `PlaceName`,
           DATE_FORMAT(l.`StartLocal`, '%Y-%m-%d %H:%i:%s') AS `StartLocal`, DATE_FORMAT(l.`EndLocal`, '%Y-%m-%d %H:%i:%s') AS `EndLocal`,
           l.`Status`, l.`CancelReason`
        FROM `Lessons` l LEFT JOIN `Places` p ON p.`PlaceID` = l.`PlaceID`
        WHERE l.`ClubID` = _ClubID AND (mycoachid = 0 OR l.`CoachUserID` = mycoachid)
          AND l.`StartLocal` >= TIMESTAMP(_From) AND l.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY)
        ORDER BY l.`StartLocal`, l.`LessonID`;
    SELECT 'players' AS _set, lp.`LessonID`, lp.`LessonPlayerID`, lp.`MemberID`, lp.`ForName`, lp.`Status`, lp.`Outcome`, lp.`PackID`,
           lp.`PriceCents`, lp.`BillCents`, lp.`CancelLate`, lp.`Source`
        FROM `LessonPlayers` lp INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID`
        WHERE l.`ClubID` = _ClubID AND (mycoachid = 0 OR l.`CoachUserID` = mycoachid)
          AND l.`StartLocal` >= TIMESTAMP(_From) AND l.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY)
        ORDER BY lp.`LessonID`, lp.`LessonPlayerID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
