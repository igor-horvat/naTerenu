USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonsMine`;
DELIMITER $$
CREATE PROCEDURE `LessonsMine`(
    IN _UserID INT UNSIGNED,
    IN _From   DATE,                    -- Zagreb's days, inclusive, at most 62
    IN _To     DATE
)
MyProc:BEGIN
    -- MY PRIVATE LESSONS FOR RASPORED (PLAN §4.19 step 4; task 72): the lessons a member I act for plays in (my own record, or my
    -- child's as a FULL guardian -- so a child's lesson is in EVERY guardian's Raspored; a helper's never), booked or cancelled by
    -- the club (the page says why), and, for a coach, the lessons THEY give (booked). One row per lesson and member; the coach's row
    -- has Role 'coach' and the number of players. Clubs that are closed are left out; nothing about another family.
    -- Codes: 118087 the days. Sets: lessons { LessonID, ClubID, ClubName, Role, MemberID, ForName, TypeName, CoachName, PlaceName,
    --       StartLocal, EndLocal, Status, Players, PackLeft, PersonID, Level } (PersonID / Level: Raspored's Za koga pick; 0 / '' on a
    --       coach's row).
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 62 THEN
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `BookingMyMembersFill`(_UserID, 0);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonsMine`;
    CREATE TEMPORARY TABLE `tmpLessonsMine` (
        `LessonID`   int UNSIGNED NOT NULL,
        `Role`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `MemberID`   int UNSIGNED NOT NULL DEFAULT 0,
        `ForName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `PlayerStat` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `PackLeft`   int NULL DEFAULT NULL,
        PRIMARY KEY (`LessonID`, `Role`, `MemberID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT IGNORE INTO `tmpLessonsMine` (`LessonID`, `Role`, `MemberID`, `ForName`, `PlayerStat`, `PackLeft`)
        SELECT l.`LessonID`, 'player', lp.`MemberID`, lp.`ForName`, lp.`Status`, IF(pk.`PackID` IS NULL, NULL, pk.`Lessons` - pk.`Used`)
        FROM `LessonPlayers` lp
        INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = lp.`MemberID`
        INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID`
        LEFT JOIN `LessonPacks` pk ON pk.`PackID` = lp.`PackID`
        WHERE l.`StartLocal` >= TIMESTAMP(_From) AND l.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY)
          AND (lp.`Status` = 'booked' OR lp.`CancelledBy` = 'staff');
    INSERT IGNORE INTO `tmpLessonsMine` (`LessonID`, `Role`, `MemberID`, `ForName`, `PlayerStat`)
        SELECT l.`LessonID`, 'coach', 0, '', 'booked' FROM `Lessons` l
        INNER JOIN `ClubRoles` r ON r.`ClubID` = l.`ClubID` AND r.`UserID` = _UserID AND r.`Role` = 'coach' AND r.`Active` = 1
        WHERE l.`CoachUserID` = _UserID AND l.`Status` = 'booked'
          AND l.`StartLocal` >= TIMESTAMP(_From) AND l.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY);
    SELECT 'lessons' AS _set, l.`LessonID`, l.`ClubID`, c.`ShortName` AS `ClubName`, t.`Role`, NULLIF(t.`MemberID`, 0) AS `MemberID`, t.`ForName`,
           l.`TypeName`, l.`CoachName`, IFNULL(p.`Name`, '') AS `PlaceName`,
           DATE_FORMAT(l.`StartLocal`, '%Y-%m-%d %H:%i:%s') AS `StartLocal`, DATE_FORMAT(l.`EndLocal`, '%Y-%m-%d %H:%i:%s') AS `EndLocal`,
           IF(l.`Status` = 'cancelled' OR t.`PlayerStat` = 'cancelled', 'cancelled', 'booked') AS `Status`,
           (SELECT COUNT(*) FROM `LessonPlayers` x WHERE x.`LessonID` = l.`LessonID` AND x.`Live` = 1) AS `Players`, t.`PackLeft`,
           IFNULL(m.`PersonID`, 0) AS `PersonID`, IFNULL(tm.`Level`, '') AS `Level`
        FROM `tmpLessonsMine` t
        INNER JOIN `Lessons` l ON l.`LessonID` = t.`LessonID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID` AND t.`Role` = 'player'
        LEFT JOIN `tmpBookMine` tm ON tm.`MemberID` = t.`MemberID` AND t.`Role` = 'player'
        INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID` AND c.`Status` <> 'closed'
        LEFT JOIN `Places` p ON p.`PlaceID` = l.`PlaceID`
        ORDER BY l.`StartLocal`, l.`LessonID`, t.`Role`, t.`ForName`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonsMine`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
