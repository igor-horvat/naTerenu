USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceSave`;
DELIMITER $$
CREATE PROCEDURE `AttendanceSave`(
    IN _UserID        INT UNSIGNED,
    IN _EventID       INT UNSIGNED,
    IN _OccurDate     DATE,          -- the occurrence (its ORIGINAL day)
    IN _AllPresentAt  DATETIME(3),   -- "Svi prisutni" tapped at (UTC), or NULL
    IN _Marks         JSON           -- [{ MemberID | CoachUserID, Status, Reason, Guest, TappedAt 'YYYY-MM-DD HH:MM:SS.mmm' UTC,
                                     --    Via 'tap' | 'scan', ScanMark '' | 'offline' (task 78) }], in tap order
)
MyProc:BEGIN
    -- SAVE TAPS ON ONE SHEET (PLAN §4.8 steps 1-3; task 17): what the coach's phone sends -- one tap at once, or every tap
    -- it kept while there was no connection, IN THE ORDER THEY WERE TAPPED. WHO: AttendanceAccessCheck (the board; a coach
    -- of one of the event's groups for 7 days after the day; a team manager while the club allows it).
    --   "SVI PRISUTNI" (_AllPresentAt) ONLY ADDS THE ROWS THAT ARE MISSING: every member on the occurrence's list without a
    --   row becomes PRESENT -- or EXCUSED with the reason when their RSVP was "Ne dolazim" (PLAN §4.8 step 1: pre-filled) --
    --   and the caller, when a coach / team manager of one of its groups, a coach present. A row that exists is never touched
    --   by it, so it may come again (a resend) and changes nothing.
    --   EACH MARK goes through AttendanceMarkApply (THE one writer: new | changed -> logged | same | stale), so THE SAME
    --   BATCH SENT TWICE CHANGES NOTHING (a phone that lost the answer sends again) and a tap older than the row's last one
    --   loses. A member must be on the occurrence's list, or already on the sheet, or come as a GUEST (Guest 1: a member of
    --   the club with a stay in one of its groups that day, not left; 117732); else 117726. A coach must hold a coach /
    --   team-manager role in the club now (or be on the sheet already; 117731); a coach is present or absent (117727).
    --   A refused mark is answered in `results` with its code; the others are saved (one transaction).
    -- A MARK FROM A SCANNED CARD (task 78, PLAN §4.23) is a mark like any other with Via 'scan' (and ScanMark 'offline' when
    -- the card was shown with no connection): the phone checked the card's code against AttendanceCardsGet's keys; the
    -- sheet's rules here are the same for it. "Svi prisutni"'s rows say Via 'all'. Anything else is 'tap'.
    -- Taps from the future (a phone's clock ahead) count as now. Codes (the whole call): 117721 (403) | 117707 | 117003 |
    -- 117004 | 117722 | 117723 | 117724 | 117725 | 117733 (more than 300 marks / not a list).
    -- Sets: results { Idx, Result: new | changed | same | stale | refused, Code }, saved { AllPresentNew, New, Changed },
    -- event { EventID, OccurDate, ClubID }.
    DECLARE mycode, mywc, mymcode INT DEFAULT 0;
    DECLARE myclub, mymember, mycoach, mygroup INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myguest, myfromrsvp, mydone, myiscoach TINYINT UNSIGNED DEFAULT 0;
    DECLARE myuntil, myday, mytoday DATE DEFAULT NULL;
    DECLARE mynow, mytap, myallat DATETIME(3) DEFAULT NULL;
    DECLARE myafter SMALLINT DEFAULT 0;
    DECLARE myname, mycoachname VARCHAR(101) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myreason VARCHAR(300) DEFAULT '';
    DECLARE myres VARCHAR(10) DEFAULT '';
    DECLARE myvia, myscan VARCHAR(10) DEFAULT '';
    DECLARE myidx, myallnew, mynew, mychanged INT DEFAULT 0;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT t.`Idx`, IFNULL(t.`MemberID`, 0), IFNULL(t.`CoachUserID`, 0), IFNULL(t.`GroupID`, 0), t.`Guest`, t.`CoachName`, t.`Status`, t.`Reason`, t.`TappedAt`,
            IF(t.`Status` = 'excused' AND r.`Answer` = 'no' AND t.`Reason` = r.`Reason` AND t.`Reason` <> '', 1, 0), t.`Via`, t.`ScanMark`
        FROM `tmpAttMarks` t
        LEFT JOIN `EventReplies` r ON r.`EventID` = _EventID AND r.`OccurDate` = _OccurDate AND r.`MemberID` = t.`MemberID`
        WHERE t.`Code` = 0 ORDER BY t.`Idx`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AttendanceSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `AttendanceAccessCheck`(_UserID, _EventID, _OccurDate, mycode, myclub, myboard, mywc, myuntil);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF _Marks IS NULL OR JSON_TYPE(_Marks) <> 'ARRAY' OR JSON_LENGTH(_Marks) > 300 THEN
        SELECT 117733 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = UTC_TIMESTAMP(3);
    SET mydone = 0;
    SELECT DATE(o.`StartLocal`) INTO myday FROM `tmpEventOcc` o LIMIT 1;
    SET mydone = 0;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    SET myafter = DATEDIFF(mytoday, myday);
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    SET myiscoach = IF(EXISTS (
        SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE eg.`EventID` = _EventID AND r.`UserID` = _UserID AND r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')), 1, 0);
    CALL `EventOccMembersFill`();

    -- ---- the marks, validated -------------------------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS `tmpAttMarks`;
    CREATE TEMPORARY TABLE `tmpAttMarks` (
        `Idx`          int(11) UNSIGNED NOT NULL,
        `MemberID`     int(11) UNSIGNED NULL,
        `CoachUserID`  int(11) UNSIGNED NULL,
        `Status`       varchar(10) COLLATE utf8mb4_unicode_ci NULL,
        `Reason`       varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Guest`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `TappedAt`     datetime(3) NULL,
        `Via`          varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'tap',
        `ScanMark`     varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `GroupID`      int(11) UNSIGNED NULL,
        `CoachName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Valid`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `Code`         int(11) NOT NULL DEFAULT '0',
        PRIMARY KEY (`Idx`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttResults`;
    CREATE TEMPORARY TABLE `tmpAttResults` (`Idx` int(11) UNSIGNED NOT NULL, `Result` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL, PRIMARY KEY (`Idx`))
        ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpAttMarks` (`Idx`, `MemberID`, `CoachUserID`, `Status`, `Reason`, `Guest`, `TappedAt`, `Via`, `ScanMark`)
        SELECT j.`idx`, NULLIF(j.`MemberID`, 0), NULLIF(j.`CoachUserID`, 0), j.`Status`, LEFT(TRIM(IFNULL(j.`Reason`, '')), 300), IF(IFNULL(j.`Guest`, 0) = 1, 1, 0), j.`TappedAt`,
            IF(IFNULL(j.`Via`, '') = 'scan' AND j.`CoachUserID` IS NULL, 'scan', 'tap'), IF(IFNULL(j.`Via`, '') = 'scan' AND IFNULL(j.`ScanMark`, '') = 'offline', 'offline', '')
        FROM JSON_TABLE(_Marks, '$[*]' COLUMNS (
            `idx`          FOR ORDINALITY,
            `MemberID`     INT UNSIGNED PATH '$.MemberID' NULL ON EMPTY NULL ON ERROR,
            `CoachUserID`  INT UNSIGNED PATH '$.CoachUserID' NULL ON EMPTY NULL ON ERROR,
            `Status`       VARCHAR(10) PATH '$.Status' NULL ON EMPTY NULL ON ERROR,
            `Reason`       VARCHAR(300) PATH '$.Reason' NULL ON EMPTY NULL ON ERROR,
            `Guest`        INT PATH '$.Guest' NULL ON EMPTY NULL ON ERROR,
            `TappedAt`     DATETIME(3) PATH '$.TappedAt' NULL ON EMPTY NULL ON ERROR,
            `Via`          VARCHAR(10) PATH '$.Via' NULL ON EMPTY NULL ON ERROR,
            `ScanMark`     VARCHAR(10) PATH '$.ScanMark' NULL ON EMPTY NULL ON ERROR)) j;
    -- a tap from the future (the phone's clock ahead) or with no time counts as now
    UPDATE `tmpAttMarks` SET `TappedAt` = mynow WHERE `TappedAt` IS NULL OR `TappedAt` > mynow;
    -- a bad mark: no status, both or neither of member / coach, a coach "excused"
    UPDATE `tmpAttMarks` SET `Code` = 117727
        WHERE IFNULL(`Status`, '') NOT IN ('present', 'absent', 'excused', 'late')
           OR (`MemberID` IS NULL AND `CoachUserID` IS NULL) OR (`MemberID` IS NOT NULL AND `CoachUserID` IS NOT NULL)
           OR (`CoachUserID` IS NOT NULL AND `Status` NOT IN ('present', 'absent'));
    -- a member on the occurrence's list: their group from the list
    UPDATE `tmpAttMarks` t INNER JOIN `tmpOccMembers` om ON om.`MemberID` = t.`MemberID`
        SET t.`GroupID` = om.`GroupID`, t.`Guest` = 0, t.`Valid` = 1
        WHERE t.`Code` = 0 AND t.`MemberID` IS NOT NULL;
    -- a member already on the sheet (a guest, or moved off the list since): the row's own group and guest flag
    UPDATE `tmpAttMarks` t INNER JOIN `Attendance` a ON a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` = t.`MemberID`
        SET t.`GroupID` = a.`GroupID`, t.`Guest` = a.`Guest`, t.`Valid` = 1
        WHERE t.`Code` = 0 AND t.`MemberID` IS NOT NULL AND t.`Valid` = 0;
    -- A GUEST: a member of this club, in one of its groups that day, not left by then
    UPDATE `tmpAttMarks` t
        SET t.`GroupID` = (SELECT MIN(mg.`GroupID`) FROM `MemberGroups` mg
                               INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`ClubID` = myclub
                                                         AND (m.`LeftDate` IS NULL OR m.`LeftDate` > _OccurDate)
                               WHERE mg.`MemberID` = t.`MemberID` AND mg.`FromDate` <= _OccurDate AND (mg.`ToDate` IS NULL OR mg.`ToDate` > _OccurDate))
        WHERE t.`Code` = 0 AND t.`MemberID` IS NOT NULL AND t.`Valid` = 0 AND t.`Guest` = 1;
    UPDATE `tmpAttMarks` SET `Valid` = 1 WHERE `Code` = 0 AND `MemberID` IS NOT NULL AND `Valid` = 0 AND `Guest` = 1 AND `GroupID` IS NOT NULL;
    UPDATE `tmpAttMarks` SET `Code` = IF(`Guest` = 1, 117732, 117726) WHERE `Code` = 0 AND `MemberID` IS NOT NULL AND `Valid` = 0;
    -- a coach: an active coach / team-manager role in the club now, or on the sheet already (the role may have ended since)
    UPDATE `tmpAttMarks` t INNER JOIN `Users` u ON u.`UserID` = t.`CoachUserID`
        SET t.`CoachName` = LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101), t.`Valid` = 1
        WHERE t.`Code` = 0 AND t.`CoachUserID` IS NOT NULL
          AND (EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = myclub AND r.`UserID` = t.`CoachUserID` AND r.`Active` = 1
                       AND r.`Role` IN ('coach', 'team_manager'))
               OR EXISTS (SELECT 1 FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`CoachUserID` = t.`CoachUserID`));
    UPDATE `tmpAttMarks` SET `Code` = 117731 WHERE `Code` = 0 AND `CoachUserID` IS NOT NULL AND `Valid` = 0;

    START TRANSACTION;
    -- one occurrence's saves wait for each other (two coaches' phones at once)
    SELECT e.`EventID` INTO mylock FROM `Events` e WHERE e.`EventID` = _EventID FOR UPDATE;
    -- ---- "Svi prisutni": only the rows that are missing ---------------------------------------------------------------
    IF _AllPresentAt IS NOT NULL THEN
        SET myallat = LEAST(_AllPresentAt, mynow);
        INSERT INTO `Attendance` (`ClubID`, `EventID`, `OccurDate`, `Kind`, `MemberID`, `GroupID`, `Guest`, `Status`, `Reason`, `FromRsvp`, `Via`, `MarkedAt`,
                `ByUserID`, `ByName`, `CreatedAt`)
            SELECT myclub, _EventID, _OccurDate, 'member', om.`MemberID`, om.`GroupID`, 0,
                IF(r.`Answer` = 'no', 'excused', 'present'), IF(r.`Answer` = 'no', r.`Reason`, ''), IF(r.`Answer` = 'no', 1, 0), 'all', myallat,
                _UserID, myname, NOW()
            FROM `tmpOccMembers` om
            LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`
            WHERE NOT EXISTS (SELECT 1 FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` = om.`MemberID`);
        SET myallnew = ROW_COUNT();
        IF myiscoach = 1 AND NOT EXISTS (SELECT 1 FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`CoachUserID` = _UserID) THEN
            INSERT INTO `Attendance` (`ClubID`, `EventID`, `OccurDate`, `Kind`, `CoachUserID`, `CoachName`, `Status`, `Via`, `MarkedAt`, `ByUserID`, `ByName`, `CreatedAt`)
                VALUES (myclub, _EventID, _OccurDate, 'coach', _UserID, myname, 'present', 'all', myallat, _UserID, myname, NOW());
        END IF;
    END IF;
    -- ---- each tap, in order ----------------------------------------------------------------------------------------
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myidx, mymember, mycoach, mygroup, myguest, mycoachname, mystatus, myreason, mytap, myfromrsvp, myvia, myscan;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `AttendanceMarkApply`(myclub, _EventID, _OccurDate, IF(mycoach > 0, 'coach', 'member'), mymember, mygroup, myguest, mycoach, mycoachname,
            mystatus, myreason, myfromrsvp, mytap, _UserID, myname, myafter, myvia, myscan, myres);
        SET mydone = 0;
        INSERT INTO `tmpAttResults` (`Idx`, `Result`) VALUES (myidx, myres);
    END LOOP;
    CLOSE mycur;
    COMMIT;
    SELECT 'results' AS _set, t.`Idx`, IF(t.`Code` <> 0, 'refused', IFNULL(x.`Result`, '')) AS `Result`, t.`Code`
        FROM `tmpAttMarks` t LEFT JOIN `tmpAttResults` x ON x.`Idx` = t.`Idx` ORDER BY t.`Idx`;
    -- counted into locals first: a temporary table cannot be read twice in one statement
    SELECT CAST(IFNULL(SUM(`Result` = 'new'), 0) AS UNSIGNED), CAST(IFNULL(SUM(`Result` = 'changed'), 0) AS UNSIGNED) INTO mynew, mychanged FROM `tmpAttResults`;
    SELECT 'saved' AS _set, myallnew AS `AllPresentNew`, mynew AS `New`, mychanged AS `Changed`;
    SELECT 'event' AS _set, _EventID AS `EventID`, _OccurDate AS `OccurDate`, myclub AS `ClubID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttResults`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttMarks`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
