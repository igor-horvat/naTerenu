USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonOptionsMine`;
DELIMITER $$
CREATE PROCEDURE `LessonOptionsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- WHERE, WITH WHOM AND FOR WHOM I MAY BOOK A PRIVATE LESSON (PLAN §4.19 step 4; task 72): Moje › Privatni sati' first answer.
    -- The clubs with the feature 'lessons' on where I act for a current member -- my own record or my child's as a FULL guardian
    -- (a helper is never offered: rule of task 70) --, active or paused; their coaches who give lessons (LessonCoachCheck's rule);
    -- the active types (a coach's own and the club's) with their packs on sale; the packs my members hold that still have lessons
    -- left and have not expired. Nothing about another family: no other player, no criminal-record answer (a minor's lesson with a
    -- coach who may not is refused later, neutrally: LessonFreeGet / LessonBook 118094).
    -- Sets: clubs { ClubID, ClubName, Status, BillAt, CancelHours, LateCancel }, members { ClubID, MemberID, Name, Surname, Level,
    --       Minor }, coaches { ClubID, CoachUserID, Name }, types { TypeID, ClubID, CoachUserID, Name, Minutes, MaxPlayers,
    --       PriceCents }, offers { OfferID, TypeID, Lessons, PriceCents, ValidWeeks }, packs { PackID, MemberID, TypeID, Name,
    --       Lessons, Used, Left, ValidUntil }.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `BookingMyMembersFill`(_UserID, 0);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonClubs`;
    CREATE TEMPORARY TABLE `tmpLessonClubs` (`ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLessonClubs` (`ClubID`) SELECT DISTINCT tm.`ClubID` FROM `tmpBookMine` tm;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpFeatureClubs` (`ClubID`) SELECT lc.`ClubID` FROM `tmpLessonClubs` lc;
    CALL `ClubFeaturesFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    DELETE lc FROM `tmpLessonClubs` lc
        LEFT JOIN `tmpClubFeatures` f ON f.`ClubID` = lc.`ClubID` AND f.`Feature` = 'lessons' AND f.`IsOn` = 1
        WHERE f.`ClubID` IS NULL;
    DELETE lc FROM `tmpLessonClubs` lc INNER JOIN `Clubs` c ON c.`ClubID` = lc.`ClubID` WHERE c.`Status` NOT IN ('active', 'paused');
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonGivers`;
    CREATE TEMPORARY TABLE `tmpLessonGivers` (
        `ClubID`      int(11) UNSIGNED NOT NULL,
        `CoachUserID` int(11) UNSIGNED NOT NULL,
        PRIMARY KEY (`ClubID`, `CoachUserID`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLessonGivers` (`ClubID`, `CoachUserID`)
        SELECT lc.`ClubID`, lc.`CoachUserID` FROM `LessonCoaches` lc
        INNER JOIN `tmpLessonClubs` t ON t.`ClubID` = lc.`ClubID`
        INNER JOIN `ClubRoles` r ON r.`ClubID` = lc.`ClubID` AND r.`UserID` = lc.`CoachUserID` AND r.`Role` = 'coach' AND r.`Active` = 1
        INNER JOIN `Users` u ON u.`UserID` = lc.`CoachUserID` AND u.`DeletedAt` IS NULL
        WHERE lc.`GivesLessons` = 1;
    SELECT 'clubs' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status`,
           IFNULL(s.`BillAt`, 'booking') AS `BillAt`, IFNULL(s.`CancelHours`, 24) AS `CancelHours`, IFNULL(s.`LateCancel`, 'all') AS `LateCancel`
        FROM `tmpLessonClubs` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID`
        LEFT JOIN `LessonSettings` s ON s.`ClubID` = c.`ClubID`
        ORDER BY c.`ShortName`;
    SELECT 'members' AS _set, tm.`ClubID`, tm.`MemberID`, tm.`Name`, tm.`Surname`, tm.`Level`,
           IF(tm.`BirthDate` IS NULL OR tm.`BirthDate` > mytoday - INTERVAL 18 YEAR, 1, 0) AS `Minor`
        FROM `tmpBookMine` tm
        WHERE tm.`ClubID` IN (SELECT t.`ClubID` FROM `tmpLessonClubs` t)
        ORDER BY tm.`ClubID`, tm.`Level` = 'own' DESC, tm.`Name`, tm.`Surname`;
    SELECT 'coaches' AS _set, g.`ClubID`, g.`CoachUserID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `Name`
        FROM `tmpLessonGivers` g INNER JOIN `Users` u ON u.`UserID` = g.`CoachUserID`
        ORDER BY g.`ClubID`, u.`Name`, u.`Surname`;
    SELECT 'types' AS _set, lt.`TypeID`, lt.`ClubID`, lt.`CoachUserID`, lt.`Name`, lt.`Minutes`, lt.`MaxPlayers`, lt.`PriceCents`
        FROM `LessonTypes` lt
        WHERE lt.`Active` = 1 AND lt.`ClubID` IN (SELECT t.`ClubID` FROM `tmpLessonClubs` t)
          AND (lt.`CoachUserID` IS NULL OR EXISTS (SELECT 1 FROM `tmpLessonGivers` g WHERE g.`ClubID` = lt.`ClubID` AND g.`CoachUserID` = lt.`CoachUserID`))
        ORDER BY lt.`ClubID`, lt.`CoachUserID` IS NULL, lt.`Minutes`, lt.`Name`;
    SELECT 'offers' AS _set, po.`OfferID`, po.`TypeID`, po.`Lessons`, po.`PriceCents`, po.`ValidWeeks`
        FROM `LessonPackOffers` po INNER JOIN `LessonTypes` lt ON lt.`TypeID` = po.`TypeID` AND lt.`Active` = 1
        WHERE po.`Active` = 1 AND lt.`ClubID` IN (SELECT t.`ClubID` FROM `tmpLessonClubs` t)
        ORDER BY po.`TypeID`, po.`Lessons`;
    SELECT 'packs' AS _set, pk.`PackID`, pk.`MemberID`, pk.`TypeID`, pk.`Name`, pk.`Lessons`, pk.`Used`, pk.`Lessons` - pk.`Used` AS `Left`,
           DATE_FORMAT(pk.`ValidUntil`, '%Y-%m-%d') AS `ValidUntil`
        FROM `LessonPacks` pk INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = pk.`MemberID`
        WHERE pk.`Status` = 'active' AND pk.`Used` < pk.`Lessons` AND pk.`ValidUntil` >= mytoday
          AND pk.`ClubID` IN (SELECT t.`ClubID` FROM `tmpLessonClubs` t)
        ORDER BY pk.`MemberID`, pk.`ValidUntil`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonGivers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
