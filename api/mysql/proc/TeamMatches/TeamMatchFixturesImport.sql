USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchFixturesImport`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchFixturesImport`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,
    IN _Rows    JSON,             -- [{ Line, Date 'YYYY-MM-DD', Time 'HH:MM', Minutes, Opponent, Venue, Place, Competition, MeetMinutes }]
                                  -- (teamMatchRules.ts parseFixturesCsv read the file: every cell already checked)
    IN _Apply   TINYINT UNSIGNED  -- 0 = what would happen (Provjeri), 1 = make them (Uvezi)
)
MyProc:BEGIN
    -- A SEASON'S FIXTURES FROM A CSV (PLAN §4.24 step 1; task 79): one match event per line for ONE team (a group of a team sport: else
    -- 118213), with its match row (home or away, the competition, Source 'csv'). WHO: the event's writers for the group (EventWriteCheck:
    -- the board, its coach; a team manager while the club allows it), then ClubWriteCheck. EACH LINE THROUGH EventDataCheck (the event
    -- form's checks: a day not past, a length, the meet time) -> its code; A LINE THAT IS ALREADY THERE (a match of this group at the same
    -- start, or twice in the file) is skipped and said ('duplicate', 118211). NOTHING IS MADE WHILE ANY LINE IS REFUSED (Applied 0, the
    -- lines with their codes). At most 200 lines (118210). Sets: rows [{ Line, Result: new | duplicate | refused, Code, EventID }], made { New, Duplicates }.
    DECLARE mycode, myrowcode INT DEFAULT 0;
    DECLARE myfc INT DEFAULT 0;
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE myperiods, myminutes TINYINT UNSIGNED DEFAULT 2;
    DECLARE mydone, myidx, myline, mymeet, mylen INT DEFAULT 0;
    DECLARE mystart, myend DATETIME DEFAULT NULL;
    DECLARE myopp VARCHAR(120) DEFAULT '';
    DECLARE myplace VARCHAR(120) DEFAULT '';
    DECLARE mycomp VARCHAR(80) DEFAULT '';
    DECLARE myvenue VARCHAR(8) DEFAULT 'home';
    DECLARE mygroupname VARCHAR(60) DEFAULT '';
    DECLARE myevent INT UNSIGNED DEFAULT 0;
    DECLARE myrefused, mynew, mydups INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mycur CURSOR FOR SELECT f.`Idx`, f.`Line`, f.`StartLocal`, f.`EndLocal`, f.`MeetMinutes` FROM `tmpFixtures` f WHERE f.`Result` = '' ORDER BY f.`Idx`;
    DECLARE mymake CURSOR FOR SELECT f.`Idx`, f.`StartLocal`, f.`EndLocal`, f.`MeetMinutes`, f.`Opponent`, f.`Place`, f.`Competition`, f.`Venue`
        FROM `tmpFixtures` f WHERE f.`Result` = 'new' ORDER BY f.`Idx`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchFixturesImport: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    SET mygroups = JSON_ARRAY(IFNULL(_GroupID, 0));
    CALL `EventWriteCheck`(_UserID, _ClubID, mygroups, mycode);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118212, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'matches', myfc);
    SET mydone = 0;
    SELECT sp.`Code`, g.`Name` INTO mysport, mygroupname
        FROM `ClubGroups` g INNER JOIN `Sections` s ON s.`SectionID` = g.`SectionID` INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID` AND sp.`Kind` = 'team'
        WHERE g.`GroupID` = _GroupID AND g.`ClubID` = _ClubID AND g.`Active` = 1;
    IF mydone = 1 OR myfc <> 0 THEN
        SELECT 118213 AS exit_code; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    IF _Rows IS NULL OR JSON_TYPE(_Rows) <> 'ARRAY' OR JSON_LENGTH(_Rows) = 0 OR JSON_LENGTH(_Rows) > 200 THEN
        SELECT 118210 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TeamMatchSportFill`(mysport);
    SELECT s.`Periods`, s.`PeriodMinutes` INTO myperiods, myminutes FROM `tmpMatchSports` s LIMIT 1;
    SET mydone = 0;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    DROP TEMPORARY TABLE IF EXISTS `tmpFixtures`;
    CREATE TEMPORARY TABLE `tmpFixtures` (
        `Idx`         int(11) UNSIGNED NOT NULL,
        `Line`        int(11) NOT NULL DEFAULT '0',
        `StartLocal`  datetime NULL,
        `EndLocal`    datetime NULL,
        `MeetMinutes` int(11) NULL,
        `Opponent`    varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Place`       varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Competition` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Venue`       varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'home',
        `Result`      varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Code`        int(11) NOT NULL DEFAULT '0',
        `EventID`     int(11) UNSIGNED NULL,
        PRIMARY KEY (`Idx`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpFixtures` (`Idx`, `Line`, `StartLocal`, `EndLocal`, `MeetMinutes`, `Opponent`, `Place`, `Competition`, `Venue`)
        SELECT j.`idx`, IFNULL(j.`Line`, j.`idx`),
            IF(j.`Date` REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND j.`Time` REGEXP '^[0-9]{2}:[0-9]{2}$',
                STR_TO_DATE(CONCAT(j.`Date`, ' ', j.`Time`), '%Y-%m-%d %H:%i'), NULL),
            IF(j.`Date` REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND j.`Time` REGEXP '^[0-9]{2}:[0-9]{2}$',
                STR_TO_DATE(CONCAT(j.`Date`, ' ', j.`Time`), '%Y-%m-%d %H:%i') + INTERVAL LEAST(GREATEST(IFNULL(j.`Minutes`, 90), 15), 300) MINUTE, NULL),
            NULLIF(j.`MeetMinutes`, 0), LEFT(TRIM(IFNULL(j.`Opponent`, '')), 120) COLLATE utf8mb4_unicode_ci,
            LEFT(TRIM(IFNULL(j.`Place`, '')), 120) COLLATE utf8mb4_unicode_ci, LEFT(TRIM(IFNULL(j.`Competition`, '')), 80) COLLATE utf8mb4_unicode_ci,
            IF(j.`Venue` IN ('home', 'away', 'neutral'), j.`Venue`, 'home') COLLATE utf8mb4_unicode_ci
        FROM JSON_TABLE(_Rows, '$[*]' COLUMNS (
            `idx`         FOR ORDINALITY,
            `Line`        INT PATH '$.Line' NULL ON EMPTY NULL ON ERROR,
            `Date`        VARCHAR(10) PATH '$.Date' NULL ON EMPTY NULL ON ERROR,
            `Time`        VARCHAR(5) PATH '$.Time' NULL ON EMPTY NULL ON ERROR,
            `Minutes`     INT PATH '$.Minutes' NULL ON EMPTY NULL ON ERROR,
            `Opponent`    VARCHAR(200) PATH '$.Opponent' NULL ON EMPTY NULL ON ERROR,
            `Place`       VARCHAR(200) PATH '$.Place' NULL ON EMPTY NULL ON ERROR,
            `Competition` VARCHAR(200) PATH '$.Competition' NULL ON EMPTY NULL ON ERROR,
            `Venue`       VARCHAR(10) PATH '$.Venue' NULL ON EMPTY NULL ON ERROR,
            `MeetMinutes` INT PATH '$.MeetMinutes' NULL ON EMPTY NULL ON ERROR)) j;
    UPDATE `tmpFixtures` SET `Result` = 'refused', `Code` = 118210 WHERE `StartLocal` IS NULL OR CHAR_LENGTH(`Opponent`) < 2;
    -- already there: a match of this group at the same start
    UPDATE `tmpFixtures` f SET f.`Result` = 'duplicate', f.`Code` = 118211
        WHERE f.`Result` = '' AND EXISTS (SELECT 1 FROM `Events` e INNER JOIN `EventGroups` eg ON eg.`EventID` = e.`EventID` AND eg.`GroupID` = _GroupID
                                          WHERE e.`ClubID` = _ClubID AND e.`Kind` = 'match' AND e.`DeletedAt` IS NULL AND e.`StartLocal` = f.`StartLocal`);
    -- twice in the file: the first stays
    DROP TEMPORARY TABLE IF EXISTS `tmpFixtureFirst`;
    CREATE TEMPORARY TABLE `tmpFixtureFirst` (`StartLocal` datetime NOT NULL, `Idx` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`StartLocal`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpFixtureFirst` (`StartLocal`, `Idx`)
        SELECT f.`StartLocal`, MIN(f.`Idx`) FROM `tmpFixtures` f WHERE f.`Result` = '' GROUP BY f.`StartLocal`;
    UPDATE `tmpFixtures` f INNER JOIN `tmpFixtureFirst` x ON x.`StartLocal` = f.`StartLocal`
        SET f.`Result` = 'duplicate', f.`Code` = 118211 WHERE f.`Result` = '' AND f.`Idx` <> x.`Idx`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFixtureFirst`;
    -- the event form's checks, line by line
    SET mydone = 0;
    OPEN mycur;
    checkloop: LOOP
        FETCH mycur INTO myidx, myline, mystart, myend, mymeet;
        IF mydone = 1 THEN
            LEAVE checkloop;
        END IF;
        CALL `EventDataCheck`(_ClubID, 0, 'match', mygroups, NULL, mystart, myend, mymeet, 0, NULL, 0, myrowcode);
        SET mydone = 0;
        UPDATE `tmpFixtures` SET `Result` = IF(myrowcode = 0, 'new', 'refused'), `Code` = myrowcode WHERE `Idx` = myidx;
    END LOOP;
    CLOSE mycur;
    SET mydone = 0;
    SELECT COUNT(*) INTO myrefused FROM `tmpFixtures` WHERE `Result` = 'refused';
    SELECT COUNT(*) INTO mydups FROM `tmpFixtures` WHERE `Result` = 'duplicate';
    IF myrefused = 0 AND IFNULL(_Apply, 0) = 1 THEN
        START TRANSACTION;
        SET mydone = 0;
        OPEN mymake;
        makeloop: LOOP
            FETCH mymake INTO myidx, mystart, myend, mymeet, myopp, myplace, mycomp, myvenue;
            IF mydone = 1 THEN
                LEAVE makeloop;
            END IF;
            INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceText`, `StartLocal`, `EndLocal`, `MeetMinutes`, `RepeatDays`, `RsvpOn`, `RsvpDeadlineHours`,
                    `Opponent`, `CreatedByUserID`)
                VALUES (_ClubID, 'match', LEFT(CONCAT('Utakmica ', mygroupname, ' – ', myopp), 120), myplace, mystart, myend, NULLIF(mymeet, 0), 0, 1, 0,
                    myopp, _UserID);
            SET myevent = LAST_INSERT_ID();
            INSERT INTO `EventGroups` (`EventID`, `GroupID`) VALUES (myevent, _GroupID);
            INSERT INTO `TeamMatches` (`ClubID`, `EventID`, `OccurDate`, `SportCode`, `Venue`, `Competition`, `Periods`, `PeriodMinutes`, `Source`,
                    `CreatedByUserID`, `CreatedByName`)
                VALUES (_ClubID, myevent, DATE(mystart), mysport, myvenue, mycomp, myperiods, myminutes, 'csv', _UserID, myname);
            UPDATE `tmpFixtures` SET `EventID` = myevent WHERE `Idx` = myidx;
            SET mynew = mynew + 1;
        END LOOP;
        CLOSE mymake;
        COMMIT;
    END IF;
    SELECT 'rows' AS _set, f.`Line`, f.`Result`, f.`Code`, f.`EventID`, DATE_FORMAT(f.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, f.`Opponent`
        FROM `tmpFixtures` f ORDER BY f.`Idx`;
    SELECT 'made' AS _set, mynew AS `New`, mydups AS `Duplicates`, myrefused AS `Refused`, (SELECT COUNT(*) FROM `tmpFixtures` WHERE `Result` = 'new') AS `Ready`,
        IF(myrefused = 0 AND IFNULL(_Apply, 0) = 1, 1, 0) AS `Applied`, _ClubID AS `ClubID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFixtures`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
