USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubObligationsList`;
DELIMITER $$
CREATE PROCEDURE `ClubObligationsList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _Status  VARCHAR(10),       -- open (default) | closed (done, dismissed, resolved) | all
    IN _Session CHAR(36)           -- the token's jti: the sensitive-data log's app
)
MyProc:BEGIN
    -- OBVEZE (PLAN §4.16, §2.2, §2.5 Uprava; task 25): THE CLUB'S OBLIGATIONS FOR THE BOARD, each kind only to the roles of its
    -- codebook row (ObligationKinds.Roles): the president every kind; the secretary the members' and the paperwork's (medical
    -- certificates, the coach register, members' data, the assembly, the registers, volunteers, the AED); the treasurer the money's
    -- (the statement, the annual report, the RNO, the AED). CRIMINAL-RECORD LINES (background_check, ban_step) ARE THE PRESIDENT'S
    -- ONLY -- also with the club's switch SecretarySeesBackground (the task's rule: the list names who has no check). A coach, a team
    -- manager: 117991 (Obveze is the board's).
    -- A LOOK AT HEALTH OR CRIMINAL-RECORD DATA IS LOGGED IN THE SAME CALL (PLAN §5.8; "Sensitive data" in api/CLAUDE.md): when the
    -- rows returned name members' medical certificates, ONE log row 'medical' / 'list' / 'obligations' with those members; when they
    -- name people's criminal-record checks or a ban's steps, ONE row 'background' with those persons. SensitiveAccessLogAdd drops
    -- the caller's own record and children and writes nothing when none is left.
    -- At most 2000 rows: open first, the earliest due first (no due day = now).
    -- Codes: 117001 no role in the club | 117991 not the board.
    -- Sets: my { ClubID, ClubName, ClubStatus, Today, IsPresident, IsTreasurer, IsSecretary }, kinds [{ Code, Source, Sensitive,
    --       Regulation, RegulationUrl, Confirmed, Note, SortOrder, Open, Overdue }], obligations [{ ObligationID, Kind, Source,
    --       Sensitive, MemberID, UserID, PersonID, SubjectName, Detail, DueDate, Status, FirstSeenOn, ResolvedOn, Reason, Note,
    --       DecidedByName, DecidedAt, Overdue }], counts { Open, Overdue, DueSoon, Done, Dismissed, Resolved }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myfilter VARCHAR(10) DEFAULT IF(IFNULL(_Status, '') IN ('open', 'closed', 'all'), _Status, 'open');
    DECLARE mymed, mybg INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117991 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ObligationKindsVisibleFill`(mypres, mytreas, mysec);
    DROP TEMPORARY TABLE IF EXISTS `tmpObRows`;
    CREATE TEMPORARY TABLE `tmpObRows` (`ObligationID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpObRows` (`ObligationID`)
        SELECT o.`ObligationID` FROM `Obligations` o INNER JOIN `tmpObKinds` t ON t.`Code` = o.`Kind`
        WHERE o.`ClubID` = _ClubID
          AND (myfilter = 'all' OR (myfilter = 'open' AND o.`Status` = 'open') OR (myfilter = 'closed' AND o.`Status` <> 'open'))
        ORDER BY (o.`Status` = 'open') DESC, o.`DueDate` IS NOT NULL, o.`DueDate`, o.`ObligationID`
        LIMIT 2000;

    SELECT 'my' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`,
        mypres AS `IsPresident`, mytreas AS `IsTreasurer`, mysec AS `IsSecretary`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'kinds' AS _set, k.`Code`, k.`Source`, k.`Sensitive`, k.`Regulation`, k.`RegulationUrl`, k.`Confirmed`, k.`Note`, k.`SortOrder`,
        (SELECT COUNT(*) FROM `Obligations` o WHERE o.`ClubID` = _ClubID AND o.`Kind` = k.`Code` AND o.`Status` = 'open') AS `Open`,
        (SELECT COUNT(*) FROM `Obligations` o WHERE o.`ClubID` = _ClubID AND o.`Kind` = k.`Code` AND o.`Status` = 'open' AND o.`DueDate` < mytoday) AS `Overdue`
        FROM `ObligationKinds` k INNER JOIN `tmpObKinds` t ON t.`Code` = k.`Code`
        ORDER BY k.`SortOrder`;
    SELECT 'obligations' AS _set, o.`ObligationID`, o.`Kind`, o.`Source`, k.`Sensitive`, o.`MemberID`, o.`UserID`, o.`PersonID`, o.`SubjectName`,
        o.`Detail`, o.`DueDate`, o.`Status`, o.`FirstSeenOn`, o.`ResolvedOn`, o.`Reason`, o.`Note`, o.`DecidedByName`,
        DATE_FORMAT(o.`DecidedAt`, '%Y-%m-%d %H:%i') AS `DecidedAt`,
        IF(o.`Status` = 'open' AND o.`DueDate` < mytoday, 1, 0) AS `Overdue`
        FROM `tmpObRows` r
        INNER JOIN `Obligations` o ON o.`ObligationID` = r.`ObligationID`
        INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind`
        ORDER BY (o.`Status` = 'open') DESC, o.`DueDate` IS NOT NULL, o.`DueDate`, k.`SortOrder`, o.`SubjectName`, o.`ObligationID`;
    SELECT 'counts' AS _set,
        CAST(IFNULL(SUM(o.`Status` = 'open'), 0) AS UNSIGNED) AS `Open`,
        CAST(IFNULL(SUM(o.`Status` = 'open' AND o.`DueDate` < mytoday), 0) AS UNSIGNED) AS `Overdue`,
        CAST(IFNULL(SUM(o.`Status` = 'open' AND (o.`DueDate` IS NULL OR o.`DueDate` <= mytoday + INTERVAL 30 DAY)), 0) AS UNSIGNED) AS `DueSoon`,
        CAST(IFNULL(SUM(o.`Status` = 'done'), 0) AS UNSIGNED) AS `Done`,
        CAST(IFNULL(SUM(o.`Status` = 'dismissed'), 0) AS UNSIGNED) AS `Dismissed`,
        CAST(IFNULL(SUM(o.`Status` = 'resolved'), 0) AS UNSIGNED) AS `Resolved`
        FROM `Obligations` o INNER JOIN `tmpObKinds` t ON t.`Code` = o.`Kind`
        WHERE o.`ClubID` = _ClubID;

    -- ---- THE LOOK, LOGGED (the rows returned that name health or criminal-record data) -----------------------------------------
    SELECT COUNT(*) INTO mymed FROM `tmpObRows` r INNER JOIN `Obligations` o ON o.`ObligationID` = r.`ObligationID`
        INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind` WHERE k.`Sensitive` = 'medical' AND o.`MemberID` IS NOT NULL;
    IF mymed > 0 THEN
        CALL `SensitiveSubjectsReset`();
        INSERT IGNORE INTO `tmpSensSubjects` (`MemberID`)
            SELECT o.`MemberID` FROM `tmpObRows` r INNER JOIN `Obligations` o ON o.`ObligationID` = r.`ObligationID`
            INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind` WHERE k.`Sensitive` = 'medical' AND o.`MemberID` IS NOT NULL;
        CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, IF(mypres = 1, 'president', 'secretary'), 'medical', 'list', 'obligations', NULL, NULL, NULL, _Session);
    END IF;
    SELECT COUNT(*) INTO mybg FROM `tmpObRows` r INNER JOIN `Obligations` o ON o.`ObligationID` = r.`ObligationID`
        INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind` WHERE k.`Sensitive` = 'background' AND o.`PersonID` IS NOT NULL;
    IF mybg > 0 THEN
        CALL `SensitiveSubjectsReset`();
        INSERT IGNORE INTO `tmpSensPersons` (`PersonID`)
            SELECT o.`PersonID` FROM `tmpObRows` r INNER JOIN `Obligations` o ON o.`ObligationID` = r.`ObligationID`
            INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind` WHERE k.`Sensitive` = 'background' AND o.`PersonID` IS NOT NULL;
        CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, 'president', 'background', 'list', 'obligations', NULL, NULL, NULL, _Session);
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpObRows`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
