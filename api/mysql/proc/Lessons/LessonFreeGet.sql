USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonFreeGet`;
DELIMITER $$
CREATE PROCEDURE `LessonFreeGet`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _CoachUserID INT UNSIGNED,
    IN _TypeID      INT UNSIGNED,
    IN _ForMemberID INT UNSIGNED,       -- for whom (0 = not chosen yet): a minor with a coach who may not is refused here already
    IN _From        DATE,               -- Zagreb's days, inclusive, at most 62
    IN _To          DATE
)
MyProc:BEGIN
    -- A COACH'S FREE TIMES FOR ONE TYPE (PLAN §4.19 step 4; task 72): Privatni sati' Kada?. Open slots of the coach, not started,
    -- at least as long as the type, that are FREE (no lesson booked in them) or hold a lesson OF THIS TYPE with a seat left (a lesson
    -- for 2-4 players: each player books a seat; their names are never shown here). Who: somebody who acts for a current member of
    -- the club (own or full) or its staff; the feature on. For a minor (by the record's birth date; none = a minor) the coach's
    -- clearance is asked first (LessonCoachMinorsOk): 118094, worded neutrally.
    -- Codes: 117001 | 117003 | 117009 | 118035-118037 | 118062 nobody of yours | 118084 | 118085 | 118087 the days | 118094 | 118103.
    -- Sets: slots { SlotID, StartLocal, EndLocal, PlaceID, PlaceName, LessonID, SeatsLeft }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff, myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myminutes SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mymax TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytypecoach INT UNSIGNED DEFAULT NULL;
    DECLARE myhastype TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myhasmember TINYINT UNSIGNED DEFAULT 0;
    DECLARE mywhy VARCHAR(10) DEFAULT '';
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR IFNULL(_CoachUserID, 0) = _UserID, 1, 0);
    CALL `BookingMyMembersFill`(_UserID, _ClubID);
    IF mystaff = 0 AND NOT EXISTS (SELECT 1 FROM `tmpBookMine` tm WHERE tm.`Level` IN ('own', 'full')) THEN
        SELECT 118062 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'closed' THEN
        SELECT 117003 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystaff = 0 AND mystatus NOT IN ('active', 'paused') THEN
        SELECT 117009 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LessonCoachCheck`(_ClubID, _CoachUserID, myok);
    IF myok = 0 THEN
        SELECT 118084 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 1, t.`Minutes`, t.`MaxPlayers`, t.`CoachUserID` INTO myhastype, myminutes, mymax, mytypecoach
        FROM `LessonTypes` t WHERE t.`TypeID` = IFNULL(_TypeID, 0) AND t.`ClubID` = _ClubID AND t.`Active` = 1 LIMIT 1;
    IF myhastype = 0 OR (mytypecoach IS NOT NULL AND mytypecoach <> _CoachUserID) THEN
        SELECT 118085 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 62 THEN
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ForMemberID, 0) > 0 THEN
        CALL `MemberAccessCheck`(_UserID, _ForMemberID, mylevel, mymemberclub);
        SELECT 1, m.`BirthDate` INTO myhasmember, mybirth FROM `ClubMembers` m
            WHERE m.`MemberID` = _ForMemberID AND m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()) LIMIT 1;
        IF myhasmember = 0 OR (mystaff = 0 AND (mylevel NOT IN ('own', 'full') OR mymemberclub <> _ClubID)) THEN
            SELECT 118103 AS exit_code; LEAVE MyProc;
        END IF;
        IF mybirth IS NULL OR mybirth > DATE(mynow) - INTERVAL 18 YEAR THEN
            CALL `LessonCoachMinorsOk`(_ClubID, _CoachUserID, NULL, myok, mywhy);
            IF myok = 0 THEN
                SELECT 118094 AS exit_code; LEAVE MyProc;
            END IF;
        END IF;
    END IF;
    SELECT 'slots' AS _set, s.`SlotID`, DATE_FORMAT(s.`StartLocal`, '%Y-%m-%d %H:%i:%s') AS `StartLocal`,
           DATE_FORMAT(s.`EndLocal`, '%Y-%m-%d %H:%i:%s') AS `EndLocal`, s.`PlaceID`, IFNULL(p.`Name`, '') AS `PlaceName`,
           l.`LessonID`, IF(l.`LessonID` IS NULL, mymax,
               l.`MaxPlayers` - (SELECT COUNT(*) FROM `LessonPlayers` lp WHERE lp.`LessonID` = l.`LessonID` AND lp.`Live` = 1)) AS `SeatsLeft`
        FROM `LessonSlots` s
        LEFT JOIN `Places` p ON p.`PlaceID` = s.`PlaceID`
        LEFT JOIN `Lessons` l ON l.`SlotID` = s.`SlotID` AND l.`Live` = 1
        WHERE s.`ClubID` = _ClubID AND s.`CoachUserID` = _CoachUserID AND s.`Status` = 'open'
          AND s.`StartLocal` >= TIMESTAMP(_From) AND s.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND s.`StartLocal` > mynow
          AND TIMESTAMPDIFF(MINUTE, s.`StartLocal`, s.`EndLocal`) >= myminutes
          AND (l.`LessonID` IS NULL
               OR (l.`TypeID` = _TypeID AND l.`MaxPlayers` > (SELECT COUNT(*) FROM `LessonPlayers` lp WHERE lp.`LessonID` = l.`LessonID` AND lp.`Live` = 1)))
        ORDER BY s.`StartLocal`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
