USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchLineupSet`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchLineupSet`(
    IN _UserID     INT UNSIGNED,
    IN _EventID    INT UNSIGNED,
    IN _OccurDate  DATE,
    IN _Lines      JSON,          -- [{ MemberID, Starter 0|1, Position '' | a code of the sport, ShirtNo | null, Captain 0|1 }]: THE WHOLE LINEUP
    IN _LineupShow VARCHAR(8)     -- manual | now | meet | start: when the players see it
)
MyProc:BEGIN
    -- THE LINEUP BY SPORT (PLAN §4.24 step 3; task 79): positions, shirt numbers, the starters and the bench. A picker
    -- (TeamMatchWriteCheck). THE CHECKS IN teamMatchRules.ts lineupRefusal'S ORDER (its twin): every line a player of the squad (118197),
    -- a position of the sport (118199; the plain list none), a shirt number in the sport's range and nobody else's (118198), the
    -- starters not over the most (118200); a lineup the players will see (not 'manual') COMPLETE: the starters within the sport's range
    -- and exactly one goalkeeper where it has one (118201). A squad player with no line is on the bench with no number. At most one
    -- captain (the first). 118208 once finished. Sets: lineup { TeamMatchID, ClubID, Starters, LineupShow }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypositions VARCHAR(60) DEFAULT '';
    DECLARE mygk VARCHAR(4) DEFAULT '';
    DECLARE myonmin, myonmax, mynummin, mynummax INT DEFAULT 0;
    DECLARE mystarters, mygks, mydup, mycaptain INT DEFAULT 0;
    DECLARE myshow VARCHAR(8) DEFAULT IF(IFNULL(_LineupShow, '') IN ('manual', 'now', 'meet', 'start'), _LineupShow, 'manual');
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchLineupSet: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    CALL `TeamMatchWriteCheck`(_UserID, _EventID, _OccurDate, 'picker', mycode, myclub, mysport);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Lines IS NULL OR JSON_TYPE(_Lines) <> 'ARRAY' OR JSON_LENGTH(_Lines) > 60 THEN
        SELECT 118197 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT tm.`TeamMatchID`, tm.`Status` INTO mymatch, mystatus FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate;
    IF IFNULL(mymatch, 0) = 0 THEN
        SELECT 118197 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'finished' THEN
        SELECT 118208 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TeamMatchSportFill`(mysport);
    SELECT s.`Positions`, s.`Goalkeeper`, s.`OnFieldMin`, s.`OnFieldMax`, s.`NumberMin`, s.`NumberMax`
        INTO mypositions, mygk, myonmin, myonmax, mynummin, mynummax FROM `tmpMatchSports` s LIMIT 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpLineup`;
    CREATE TEMPORARY TABLE `tmpLineup` (
        `Idx`      int(11) UNSIGNED NOT NULL,
        `MemberID` int(11) UNSIGNED NOT NULL,
        `Starter`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `Position` varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `ShirtNo`  int(11) NULL,
        `Captain`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        PRIMARY KEY (`Idx`),
        UNIQUE KEY `UK_tmpLineup_Member` (`MemberID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT IGNORE INTO `tmpLineup` (`Idx`, `MemberID`, `Starter`, `Position`, `ShirtNo`, `Captain`)
        SELECT j.`idx`, IFNULL(j.`MemberID`, 0), IF(IFNULL(j.`Starter`, 0) = 1, 1, 0), LEFT(UPPER(TRIM(IFNULL(j.`Position`, ''))), 4) COLLATE utf8mb4_unicode_ci,
            j.`ShirtNo`, IF(IFNULL(j.`Captain`, 0) = 1, 1, 0)
        FROM JSON_TABLE(_Lines, '$[*]' COLUMNS (
            `idx`      FOR ORDINALITY,
            `MemberID` INT UNSIGNED PATH '$.MemberID' NULL ON EMPTY NULL ON ERROR,
            `Starter`  INT PATH '$.Starter' NULL ON EMPTY NULL ON ERROR,
            `Position` VARCHAR(10) PATH '$.Position' NULL ON EMPTY NULL ON ERROR,
            `ShirtNo`  INT PATH '$.ShirtNo' NULL ON EMPTY NULL ON ERROR,
            `Captain`  INT PATH '$.Captain' NULL ON EMPTY NULL ON ERROR)) j;
    IF EXISTS (SELECT 1 FROM `tmpLineup` t LEFT JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = mymatch AND tp.`MemberID` = t.`MemberID` AND tp.`Status` = 'called'
               WHERE tp.`MemberID` IS NULL) THEN
        SELECT 118197 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `tmpLineup` t WHERE t.`Position` <> '' AND FIND_IN_SET(t.`Position`, mypositions) = 0) THEN
        SELECT 118199 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) - COUNT(DISTINCT t.`ShirtNo`) INTO mydup FROM `tmpLineup` t WHERE t.`ShirtNo` IS NOT NULL;
    IF mydup > 0 OR EXISTS (SELECT 1 FROM `tmpLineup` t WHERE t.`ShirtNo` IS NOT NULL AND (t.`ShirtNo` < mynummin OR t.`ShirtNo` > mynummax)) THEN
        SELECT 118198 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*), IFNULL(SUM(t.`Position` = mygk AND mygk <> ''), 0) INTO mystarters, mygks FROM `tmpLineup` t WHERE t.`Starter` = 1;
    IF mystarters > myonmax THEN
        SELECT 118200 AS exit_code; LEAVE MyProc;
    END IF;
    IF myshow <> 'manual' AND (mystarters < myonmin OR (mygk <> '' AND mygks <> 1)) THEN
        SELECT 118201 AS exit_code; LEAVE MyProc;
    END IF;
    SET mycaptain = IFNULL((SELECT MIN(t.`Idx`) FROM `tmpLineup` t WHERE t.`Captain` = 1), 0);
    START TRANSACTION;
    UPDATE `TeamMatchPlayers` tp
        LEFT JOIN `tmpLineup` t ON t.`MemberID` = tp.`MemberID`
        SET tp.`Starter` = IFNULL(t.`Starter`, 0), tp.`Position` = IFNULL(t.`Position`, ''), tp.`ShirtNo` = t.`ShirtNo`,
            tp.`Captain` = IF(t.`Idx` IS NOT NULL AND t.`Idx` = mycaptain, 1, 0)
        WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called';
    UPDATE `TeamMatches` SET `LineupShow` = myshow, `LineupShownAt` = IF(myshow = 'now', IFNULL(`LineupShownAt`, NOW()), IF(myshow = 'manual', NULL, `LineupShownAt`)),
        `UpdatedAt` = NOW() WHERE `TeamMatchID` = mymatch;
    COMMIT;
    SELECT 'lineup' AS _set, mymatch AS `TeamMatchID`, myclub AS `ClubID`, mystarters AS `Starters`, myshow AS `LineupShow`;
    DROP TEMPORARY TABLE IF EXISTS `tmpLineup`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
