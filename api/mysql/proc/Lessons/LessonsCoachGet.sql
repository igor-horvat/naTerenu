USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonsCoachGet`;
DELIMITER $$
CREATE PROCEDURE `LessonsCoachGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _From   DATE,                    -- Zagreb's days, inclusive, at most 62
    IN _To     DATE
)
MyProc:BEGIN
    -- THE COACH'S OWN PRIVATE LESSONS (PLAN §4.19 steps 1, 3, 6; task 72): Klub › Privatni sati and Moj profil trenera's row. Only the
    -- caller's own: do I give lessons (the board's mark), MAY I TAKE MINORS -- and if not, WHY (a ban, no check, the check out of
    -- date: my own records, as BackgroundMine shows them; LessonCoachMinorsOk) --, my free times and lessons in the window, my types
    -- and the club's, the club's courts to open a slot on, and this month's hours (ClubLessonHours' count).
    -- Codes: 117001 | 117002 not a coach of the club | 118035-118037 | 118087 the days.
    -- Sets: me { CoachUserID, GivesLessons, MinorsOk, MinorsWhy, ClubStatus }, slots { SlotID, StartLocal, EndLocal, PlaceID,
    --       PlaceName, SeriesID, LessonID, TypeName, Players, MaxPlayers }, types { TypeID, CoachUserID, Name, Minutes, MaxPlayers,
    --       PriceCents, Active }, offers { OfferID, TypeID, Lessons, PriceCents, ValidWeeks }, places { PlaceID, Name },
    --       month { Month, Held, NoShow, Unmarked, Minutes }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mygives, myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mywhy VARCHAR(10) DEFAULT '';
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    DECLARE mymonth DATE;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycoach = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 62 THEN
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LessonCoachCheck`(_ClubID, _UserID, mygives);
    CALL `LessonCoachMinorsOk`(_ClubID, _UserID, NULL, myok, mywhy);
    SET mymonth = DATE(mynow) - INTERVAL (DAY(mynow) - 1) DAY;
    SELECT 'me' AS _set, _UserID AS `CoachUserID`, mygives AS `GivesLessons`, myok AS `MinorsOk`, mywhy AS `MinorsWhy`, mystatus AS `ClubStatus`;
    SELECT 'slots' AS _set, s.`SlotID`, DATE_FORMAT(s.`StartLocal`, '%Y-%m-%d %H:%i:%s') AS `StartLocal`,
           DATE_FORMAT(s.`EndLocal`, '%Y-%m-%d %H:%i:%s') AS `EndLocal`, s.`PlaceID`, IFNULL(p.`Name`, '') AS `PlaceName`, s.`SeriesID`,
           l.`LessonID`, l.`TypeName`, IF(l.`LessonID` IS NULL, 0, (SELECT COUNT(*) FROM `LessonPlayers` x WHERE x.`LessonID` = l.`LessonID` AND x.`Live` = 1)) AS `Players`,
           l.`MaxPlayers`
        FROM `LessonSlots` s
        LEFT JOIN `Places` p ON p.`PlaceID` = s.`PlaceID`
        LEFT JOIN `Lessons` l ON l.`SlotID` = s.`SlotID` AND l.`Live` = 1
        WHERE s.`ClubID` = _ClubID AND s.`CoachUserID` = _UserID AND s.`Status` = 'open'
          AND s.`StartLocal` >= TIMESTAMP(_From) AND s.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY)
        ORDER BY s.`StartLocal`;
    SELECT 'types' AS _set, t.`TypeID`, t.`CoachUserID`, t.`Name`, t.`Minutes`, t.`MaxPlayers`, t.`PriceCents`, t.`Active`
        FROM `LessonTypes` t
        WHERE t.`ClubID` = _ClubID AND (t.`CoachUserID` IS NULL OR t.`CoachUserID` = _UserID)
        ORDER BY t.`Active` DESC, t.`CoachUserID` IS NULL, t.`Minutes`, t.`Name`;
    SELECT 'offers' AS _set, po.`OfferID`, po.`TypeID`, po.`Lessons`, po.`PriceCents`, po.`ValidWeeks`
        FROM `LessonPackOffers` po INNER JOIN `LessonTypes` t ON t.`TypeID` = po.`TypeID`
        WHERE t.`ClubID` = _ClubID AND (t.`CoachUserID` IS NULL OR t.`CoachUserID` = _UserID) AND po.`Active` = 1
        ORDER BY po.`TypeID`, po.`Lessons`;
    SELECT 'places' AS _set, p.`PlaceID`, p.`Name`
        FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Kind` = 'court' AND p.`Active` = 1
        ORDER BY p.`Name`;
    SELECT 'month' AS _set, DATE_FORMAT(mymonth, '%Y%m') AS `Month`,
           CAST(IFNULL(SUM(IF(x.`Held` > 0, 1, 0)), 0) AS UNSIGNED) AS `Held`, CAST(IFNULL(SUM(IF(x.`Held` = 0 AND x.`NoShow` > 0, 1, 0)), 0) AS UNSIGNED) AS `NoShow`,
           CAST(IFNULL(SUM(IF(x.`Held` = 0 AND x.`NoShow` = 0 AND x.`StartLocal` <= mynow, 1, 0)), 0) AS UNSIGNED) AS `Unmarked`,
           CAST(IFNULL(SUM(IF(x.`Held` > 0, x.`Minutes`, 0)), 0) AS UNSIGNED) AS `Minutes`
        FROM (SELECT l.`LessonID`, l.`Minutes`, l.`StartLocal`,
                     SUM(IF(lp.`Outcome` = 'held', 1, 0)) AS `Held`, SUM(IF(lp.`Outcome` = 'no_show', 1, 0)) AS `NoShow`
              FROM `Lessons` l INNER JOIN `LessonPlayers` lp ON lp.`LessonID` = l.`LessonID` AND lp.`Live` = 1
              WHERE l.`ClubID` = _ClubID AND l.`CoachUserID` = _UserID AND l.`Status` = 'booked'
                AND l.`StartLocal` >= TIMESTAMP(mymonth) AND l.`StartLocal` < TIMESTAMP(mymonth + INTERVAL 1 MONTH)
              GROUP BY l.`LessonID`, l.`Minutes`, l.`StartLocal`) x;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
