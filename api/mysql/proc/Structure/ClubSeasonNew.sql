USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSeasonNew`;
DELIMITER $$
CREATE PROCEDURE `ClubSeasonNew`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _Name      VARCHAR(20),       -- '2027/28'
    IN _StartDate DATE,
    IN _EndDate   DATE,
    IN _MoveByAge TINYINT UNSIGNED,  -- 1 = move members up by age; 0 = everybody stays in the same group
    IN _Apply     TINYINT UNSIGNED   -- 0 = THE PREVIEW (nothing is written) | 1 = do it
)
MyProc:BEGIN
    -- "NOVA SEZONA" (PLAN §4.1 step 1; ported from weAndMe: SchoolClassNewYear -- one row per year
    -- tied by a group key, docs/reference/): THE PRESIDENT OR THE SECRETARY.
    --   * every ACTIVE group of the CURRENT season is copied into the new season with the SAME
    --     GroupKey: its sport, name, place, "takes new members" and coaches. The age limits move
    --     with the season: born from / to shift by the years between the two seasons' starts
    --     (U11 of 2026/27 is 2015-2016; of 2027/28 it is 2016-2017);
    --   * members: every current member of a copied group goes to the new season. WITHOUT "by age"
    --     each stays in the same group (by key). WITH it, a member of a group that has age limits
    --     goes to the group OF THE SAME SPORT whose new limits hold their birth date (their own
    --     group when it still fits); a member with no birth date, or one no group fits, stays where
    --     they were and the preview says why (Reason noBirthDate / noAgeGroup);
    --   * the history is kept: the old rows get ToDate = today, the new ones start today
    --     (MemberGroups), and the old season with its groups stays as it was;
    --   * the new season becomes THE current one.
    -- A PREVIEW FIRST: _Apply = 0 returns the same three sets and writes nothing.
    -- Run it when the new season starts: the move happens on the day it is applied.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117010 | 117506 no name, the end is not after the
    --        start, or the start is not after the current season's | 117507 that name is there
    --        | 117510 no current season to copy.
    -- Sets: season { SeasonID (0 in the preview), Name, StartDate, EndDate, FromSeasonID, FromName,
    --       YearsShift, MoveByAge, Applied }, groups { OldGroupID, NewGroupID, Name, Sport, BornFrom,
    --       BornTo, Members }, moves { MemberID, MemberNo, Name, Surname, BirthDate, FromGroup,
    --       ToGroup, Kind: up | stay, Reason }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(20) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 20);
    DECLARE mycur, mynew, mycheck INT UNSIGNED DEFAULT 0;
    DECLARE mycurname VARCHAR(20) DEFAULT '';
    DECLARE mycurstart DATE DEFAULT NULL;
    DECLARE myyears INT DEFAULT 0;
    DECLARE mybyage TINYINT UNSIGNED DEFAULT IF(IFNULL(_MoveByAge, 0) = 1, 1, 0);
    DECLARE myapply TINYINT UNSIGNED DEFAULT IF(IFNULL(_Apply, 0) = 1, 1, 0);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubSeasonNew: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`SeasonID`, s.`Name`, s.`StartDate` INTO mycur, mycurname, mycurstart
        FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1 LIMIT 1;
    IF IFNULL(mycur, 0) = 0 THEN
        SELECT 117510 AS exit_code; LEAVE MyProc;
    END IF;
    IF myname <> '' AND EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`Name` = myname) THEN
        SELECT 117507 AS exit_code; LEAVE MyProc;
    END IF;
    IF myname = '' OR _StartDate IS NULL OR _EndDate IS NULL OR _EndDate <= _StartDate OR _StartDate <= mycurstart THEN
        SELECT 117506 AS exit_code; LEAVE MyProc;
    END IF;
    SET myyears = GREATEST(YEAR(_StartDate) - YEAR(mycurstart), 0);

    -- The groups to copy, with the new season's age limits.
    DROP TEMPORARY TABLE IF EXISTS tmp_ns_groups;
    CREATE TEMPORARY TABLE tmp_ns_groups (
        `OldGroupID` INT UNSIGNED NOT NULL PRIMARY KEY, `GroupKey` INT UNSIGNED NOT NULL, `SectionID` INT UNSIGNED NOT NULL,
        `Name` VARCHAR(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, `BornFrom` DATE NULL, `BornTo` DATE NULL,
        `PlaceID` INT UNSIGNED NULL, `TakesNewMembers` TINYINT UNSIGNED NOT NULL, `NewGroupID` INT UNSIGNED NULL) ENGINE=MEMORY;
    INSERT INTO tmp_ns_groups (`OldGroupID`, `GroupKey`, `SectionID`, `Name`, `BornFrom`, `BornTo`, `PlaceID`, `TakesNewMembers`)
        SELECT g.`GroupID`, IFNULL(g.`GroupKey`, g.`GroupID`), g.`SectionID`, g.`Name`,
               g.`BornFrom` + INTERVAL myyears YEAR, g.`BornTo` + INTERVAL myyears YEAR, g.`PlaceID`, g.`TakesNewMembers`
        FROM `ClubGroups` g WHERE g.`ClubID` = _ClubID AND g.`SeasonID` = mycur AND g.`Active` = 1;

    -- Where each current member of those groups goes: by default the same group (by key).
    DROP TEMPORARY TABLE IF EXISTS tmp_ns_moves;
    CREATE TEMPORARY TABLE tmp_ns_moves (
        `MemberID` INT UNSIGNED NOT NULL, `OldGroupID` INT UNSIGNED NOT NULL, `TargetGroupID` INT UNSIGNED NOT NULL,
        `Reason` VARCHAR(12) NOT NULL DEFAULT '', PRIMARY KEY (`MemberID`, `OldGroupID`)) ENGINE=MEMORY;
    INSERT INTO tmp_ns_moves (`MemberID`, `OldGroupID`, `TargetGroupID`)
        SELECT mg.`MemberID`, mg.`GroupID`, mg.`GroupID`
        FROM `MemberGroups` mg
        INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` AND g.`ClubID` = _ClubID AND g.`SeasonID` = mycur AND g.`Active` = 1
        INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`LeftDate` IS NULL
        WHERE mg.`ToDate` IS NULL;
    IF mybyage = 1 THEN
        -- Only from a group that has age limits; the member's own group wins when it still fits.
        UPDATE tmp_ns_moves v
            INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
            INNER JOIN `ClubGroups` g ON g.`GroupID` = v.`OldGroupID`
            SET v.`TargetGroupID` = IFNULL((
                    SELECT t.`OldGroupID` FROM tmp_ns_groups t
                    WHERE t.`SectionID` = g.`SectionID` AND (t.`BornFrom` IS NOT NULL OR t.`BornTo` IS NOT NULL)
                      AND (t.`BornFrom` IS NULL OR m.`BirthDate` >= t.`BornFrom`) AND (t.`BornTo` IS NULL OR m.`BirthDate` <= t.`BornTo`)
                    ORDER BY (t.`OldGroupID` = v.`OldGroupID`) DESC, t.`BornFrom` DESC, t.`OldGroupID` LIMIT 1), v.`OldGroupID`)
            WHERE m.`BirthDate` IS NOT NULL AND (g.`BornFrom` IS NOT NULL OR g.`BornTo` IS NOT NULL);
        UPDATE tmp_ns_moves v
            INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
            INNER JOIN tmp_ns_groups t ON t.`OldGroupID` = v.`OldGroupID`
            SET v.`Reason` = CASE
                WHEN t.`BornFrom` IS NULL AND t.`BornTo` IS NULL THEN ''
                WHEN m.`BirthDate` IS NULL THEN 'noBirthDate'
                WHEN v.`TargetGroupID` = v.`OldGroupID`
                     AND ((t.`BornFrom` IS NOT NULL AND m.`BirthDate` < t.`BornFrom`) OR (t.`BornTo` IS NOT NULL AND m.`BirthDate` > t.`BornTo`)) THEN 'noAgeGroup'
                ELSE '' END;
    END IF;

    IF myapply = 1 THEN
        START TRANSACTION;
        -- Locks the club's seasons, so two people cannot both copy the same current season.
        SELECT s.`SeasonID` INTO mycheck FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1 LIMIT 1 FOR UPDATE;
        IF IFNULL(mycheck, 0) <> mycur OR EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`Name` = myname) THEN
            ROLLBACK;
            DROP TEMPORARY TABLE IF EXISTS tmp_ns_groups;
            DROP TEMPORARY TABLE IF EXISTS tmp_ns_moves;
            SELECT 117507 AS exit_code; LEAVE MyProc;
        END IF;
        INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (_ClubID, myname, _StartDate, _EndDate, 0);
        SET mynew = LAST_INSERT_ID();
        UPDATE `Seasons` SET `IsCurrent` = IF(`SeasonID` = mynew, 1, 0) WHERE `ClubID` = _ClubID;
        INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `GroupKey`, `Name`, `BornFrom`, `BornTo`, `PlaceID`, `TakesNewMembers`, `Active`)
            SELECT _ClubID, mynew, t.`SectionID`, t.`GroupKey`, t.`Name`, t.`BornFrom`, t.`BornTo`, t.`PlaceID`, t.`TakesNewMembers`, 1
            FROM tmp_ns_groups t ORDER BY t.`OldGroupID`;
        UPDATE tmp_ns_groups t INNER JOIN `ClubGroups` n ON n.`SeasonID` = mynew AND n.`Name` = t.`Name`
            SET t.`NewGroupID` = n.`GroupID`;
        -- The coaches come along: the same roles cover the new season's groups.
        INSERT IGNORE INTO `GroupCoaches` (`ClubRoleID`, `GroupID`, `Kind`)
            SELECT gc.`ClubRoleID`, t.`NewGroupID`, gc.`Kind`
            FROM `GroupCoaches` gc
            INNER JOIN tmp_ns_groups t ON t.`OldGroupID` = gc.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`Active` = 1;
        -- The members: the old stay ends today, the new one starts today (history kept).
        UPDATE `MemberGroups` mg INNER JOIN tmp_ns_moves v ON v.`MemberID` = mg.`MemberID` AND v.`OldGroupID` = mg.`GroupID`
            SET mg.`ToDate` = GREATEST(CURDATE(), mg.`FromDate`)
            WHERE mg.`ToDate` IS NULL;
        INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`)
            SELECT DISTINCT v.`MemberID`, t.`NewGroupID`, CURDATE(), _UserID
            FROM tmp_ns_moves v INNER JOIN tmp_ns_groups t ON t.`OldGroupID` = v.`TargetGroupID`;
        -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
        CALL `ChatRosterSync`(_ClubID);
        COMMIT;
    END IF;

    SELECT 'season' AS _set, mynew AS `SeasonID`, myname AS `Name`, _StartDate AS `StartDate`, _EndDate AS `EndDate`,
        mycur AS `FromSeasonID`, mycurname AS `FromName`, myyears AS `YearsShift`, mybyage AS `MoveByAge`, myapply AS `Applied`;
    SELECT 'groups' AS _set, t.`OldGroupID`, t.`NewGroupID`, t.`Name`, sc.`Sport`, t.`BornFrom`, t.`BornTo`,
        (SELECT COUNT(DISTINCT v.`MemberID`) FROM tmp_ns_moves v WHERE v.`TargetGroupID` = t.`OldGroupID`) AS `Members`
        FROM tmp_ns_groups t INNER JOIN `Sections` sc ON sc.`SectionID` = t.`SectionID`
        ORDER BY sc.`Sport`, t.`BornFrom` DESC, t.`Name`;
    SELECT 'moves' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`, og.`Name` AS `FromGroup`, tg.`Name` AS `ToGroup`,
        IF(v.`TargetGroupID` = v.`OldGroupID`, 'stay', 'up') AS `Kind`, v.`Reason`
        FROM tmp_ns_moves v
        INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        INNER JOIN `ClubGroups` og ON og.`GroupID` = v.`OldGroupID`
        INNER JOIN `ClubGroups` tg ON tg.`GroupID` = v.`TargetGroupID`
        ORDER BY og.`Name`, m.`Surname`, m.`Name`;
    DROP TEMPORARY TABLE IF EXISTS tmp_ns_groups;
    DROP TEMPORARY TABLE IF EXISTS tmp_ns_moves;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
