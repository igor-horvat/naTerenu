USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLessonsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubLessonsGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- PRIVATNI SATI IN THE CONSOLE (PLAN §4.19 step 8; task 72): the board's page -- president, treasurer, secretary. Every active
    -- coach of the club with the mark "Daje privatne sate" (the president and the secretary set it) and, for them, whether the
    -- coach may take minors now -- YES / NO only, as the coach register's noCheck warning (LessonCoachMinorsOk; the treasurer gets
    -- nothing); the types with their packs on sale; the billing settings (the president and the treasurer change them); the packs
    -- members bought (the last 300). Nothing of a member but the name on the pack.
    -- Codes: 117001 | 117002 | 118035-118037.
    -- Sets: my { CanCoaches, CanSettings, CanTypes, SeesMinors }, coaches { CoachUserID, Name, GivesLessons, MinorsOk, FreeSlots,
    --       Upcoming }, types { TypeID, CoachUserID, CoachName, Name, Minutes, MaxPlayers, PriceCents, Active }, offers { OfferID,
    --       TypeID, Lessons, PriceCents, ValidWeeks, Active }, settings { BillAt, DueDays, CancelHours, LateCancel, NoShowCents },
    --       packs { PackID, MemberID, ForName, TypeName, Name, Lessons, Used, PriceCents, ValidUntil, Status, ChargeID, BoughtAt,
    --       BoughtByName, Expired }, places { PlaceID, Name }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myok, myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mywhy VARCHAR(10) DEFAULT '';
    DECLARE mycoachid INT UNSIGNED DEFAULT 0;
    DECLARE mybillat, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue, mycancelh SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mynoshow INT UNSIGNED DEFAULT 0;
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET myminors = IF(mypres = 1 OR mysec = 1, 1, 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonCoachList`;
    CREATE TEMPORARY TABLE `tmpLessonCoachList` (
        `CoachUserID` int UNSIGNED NOT NULL PRIMARY KEY,
        `MinorsOk`    tinyint UNSIGNED NULL DEFAULT NULL
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpLessonCoachList` (`CoachUserID`)
        SELECT r.`UserID` FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        WHERE r.`ClubID` = _ClubID AND r.`Role` = 'coach' AND r.`Active` = 1;
    IF myminors = 1 THEN
        SET mycoachid = IFNULL((SELECT MIN(t.`CoachUserID`) FROM `tmpLessonCoachList` t), 0);
        WHILE mycoachid > 0 DO
            CALL `LessonCoachMinorsOk`(_ClubID, mycoachid, NULL, myok, mywhy);
            UPDATE `tmpLessonCoachList` SET `MinorsOk` = myok WHERE `CoachUserID` = mycoachid;
            SET mycoachid = IFNULL((SELECT MIN(t.`CoachUserID`) FROM `tmpLessonCoachList` t WHERE t.`CoachUserID` > mycoachid), 0);
        END WHILE;
    END IF;
    CALL `LessonSettingsRead`(_ClubID, mybillat, mydue, mycancelh, mylaterule, mynoshow);
    SELECT 'my' AS _set, myminors AS `CanCoaches`, IF(mypres = 1 OR mytreas = 1, 1, 0) AS `CanSettings`, 1 AS `CanTypes`, myminors AS `SeesMinors`;
    SELECT 'coaches' AS _set, t.`CoachUserID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `Name`, IFNULL(lc.`GivesLessons`, 0) AS `GivesLessons`,
           t.`MinorsOk`,
           (SELECT COUNT(*) FROM `LessonSlots` s WHERE s.`ClubID` = _ClubID AND s.`CoachUserID` = t.`CoachUserID` AND s.`Status` = 'open'
               AND s.`StartLocal` > mynow AND NOT EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = s.`SlotID` AND l.`Live` = 1)) AS `FreeSlots`,
           (SELECT COUNT(*) FROM `Lessons` l2 WHERE l2.`ClubID` = _ClubID AND l2.`CoachUserID` = t.`CoachUserID` AND l2.`Status` = 'booked'
               AND l2.`StartLocal` > mynow) AS `Upcoming`
        FROM `tmpLessonCoachList` t
        INNER JOIN `Users` u ON u.`UserID` = t.`CoachUserID`
        LEFT JOIN `LessonCoaches` lc ON lc.`ClubID` = _ClubID AND lc.`CoachUserID` = t.`CoachUserID`
        ORDER BY IFNULL(lc.`GivesLessons`, 0) DESC, u.`Name`, u.`Surname`;
    SELECT 'types' AS _set, lt.`TypeID`, lt.`CoachUserID`, lt.`CoachName`, lt.`Name`, lt.`Minutes`, lt.`MaxPlayers`, lt.`PriceCents`, lt.`Active`
        FROM `LessonTypes` lt WHERE lt.`ClubID` = _ClubID
        ORDER BY lt.`Active` DESC, lt.`CoachUserID` IS NULL DESC, lt.`CoachName`, lt.`Minutes`, lt.`Name`;
    SELECT 'offers' AS _set, po.`OfferID`, po.`TypeID`, po.`Lessons`, po.`PriceCents`, po.`ValidWeeks`, po.`Active`
        FROM `LessonPackOffers` po INNER JOIN `LessonTypes` lt ON lt.`TypeID` = po.`TypeID`
        WHERE lt.`ClubID` = _ClubID AND po.`Active` = 1
        ORDER BY po.`TypeID`, po.`Lessons`;
    SELECT 'settings' AS _set, mybillat AS `BillAt`, mydue AS `DueDays`, mycancelh AS `CancelHours`, mylaterule AS `LateCancel`, mynoshow AS `NoShowCents`;
    SELECT 'packs' AS _set, pk.`PackID`, pk.`MemberID`, IFNULL(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), '') AS `ForName`, lt.`Name` AS `TypeName`,
           pk.`Name`, pk.`Lessons`, pk.`Used`, pk.`PriceCents`, DATE_FORMAT(pk.`ValidUntil`, '%Y-%m-%d') AS `ValidUntil`, pk.`Status`, pk.`ChargeID`,
           DATE_FORMAT(pk.`BoughtAt`, '%Y-%m-%d %H:%i:%s') AS `BoughtAt`, pk.`BoughtByName`, IF(pk.`ValidUntil` < DATE(mynow), 1, 0) AS `Expired`
        FROM `LessonPacks` pk
        INNER JOIN `LessonTypes` lt ON lt.`TypeID` = pk.`TypeID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = pk.`MemberID`
        WHERE pk.`ClubID` = _ClubID
        ORDER BY pk.`BoughtAt` DESC, pk.`PackID` DESC
        LIMIT 300;
    SELECT 'places' AS _set, p.`PlaceID`, p.`Name`
        FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Kind` = 'court' AND p.`Active` = 1
        ORDER BY p.`Name`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonCoachList`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
