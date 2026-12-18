USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTodayGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTodayGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- sensitive-exempt: of the obligations it gives COUNTS PER KIND only (how many open, overdue, due within 30 days, the earliest day) -- never a member's or a person's name; opening Obveze is the logged look
    -- "DANAS" IN "KLUB" MODE AND THE CONSOLE'S "PREGLED" (PLAN §2.3, §2.5, §4.16; task 25): WHAT IS WAITING, PER ROLE, in one call.
    -- Every part is in the answer ONLY for the roles that may see it -- a part a role may not see is ABSENT, not empty:
    --   groups      a coach's / team manager's own current groups with their member counts (the rosters)        coach, team manager
    --   signups     open sign-up requests                                                                        president, secretary
    --   requests    open requests of guardians (corrections, leaving)                                            president, secretary
    --   proposals   coaches' open proposals for the coach register                                              president, secretary
    --   debtors     members who owe something overdue (MemberFeeState: the one place "owes" is worked out) --
    --               Count for the three; OverdueCents for the president and the treasurer only (THE SECRETARY
    --               SEES ONLY THE COUNT: PLAN §2.1 "not amounts owed")                                          the board
    --   money       the last statement import and its age, lines waiting for a decision, suggested treasury
    --               entries                                                                                      president, treasurer
    --   lastRun     the last charge run (period, draft / issued, lines, when)                                    president, treasurer
    --   obligations the open obligations PER KIND the role sees (ObligationKindsVisibleFill): Open, Overdue,
    --               DueSoon (no due day or within 30 days), NextDue -- COUNTS ONLY                              the board
    -- The day's events are the calendar's (ClubEventsList): the API adds them for the console.
    -- Codes: 117001 no role in the club.
    -- Sets: my { ClubID, ClubName, ClubStatus, Today, IsPresident, IsTreasurer, IsSecretary, IsCoach, IsManager }, and the parts above.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mylast DATETIME DEFAULT NULL;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'my' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`,
        mypres AS `IsPresident`, mytreas AS `IsTreasurer`, mysec AS `IsSecretary`, mycoach AS `IsCoach`, mymgr AS `IsManager`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;

    -- the rosters of my groups (a coach, a team manager)
    IF mycoach = 1 OR mymgr = 1 THEN
        SELECT 'groups' AS _set, g.`GroupID`, g.`Name`,
            (SELECT COUNT(DISTINCT mg.`MemberID`) FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
                WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)) AS `Members`
            FROM `ClubGroups` g
            INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
            WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
              AND EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                          WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager'))
            ORDER BY g.`Name`;
    END IF;

    -- the paperwork waiting (the president, the secretary)
    IF mypres = 1 OR mysec = 1 THEN
        SELECT 'signups' AS _set, COUNT(*) AS `Open` FROM `SignupRequests` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'open';
        SELECT 'requests' AS _set, COUNT(*) AS `Open` FROM `MemberRequests` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'open';
        SELECT 'proposals' AS _set, COUNT(*) AS `Open` FROM `CoachProposals` p WHERE p.`ClubID` = _ClubID AND p.`Status` = 'open';
    END IF;

    -- who owes (the board): the secretary the count only
    IF mypres = 1 OR mytreas = 1 OR mysec = 1 THEN
        SELECT 'debtors' AS _set, COUNT(*) AS `Count`,
            IF(mypres = 1 OR mytreas = 1, CAST(IFNULL(SUM(fs.`OverdueCents`), 0) AS SIGNED), NULL) AS `OverdueCents`,
            IF(mypres = 1 OR mytreas = 1, CAST(IFNULL(SUM(fs.`FeeState` = 'bad'), 0) AS UNSIGNED), NULL) AS `OwesLong`
            FROM `MemberFeeState` fs WHERE fs.`ClubID` = _ClubID AND fs.`FeeState` <> 'ok';
    END IF;

    -- the money's state (the president, the treasurer)
    IF mypres = 1 OR mytreas = 1 THEN
        SET mylast = (SELECT MAX(s.`ImportedAt`) FROM `BankStatements` s WHERE s.`ClubID` = _ClubID);
        SELECT 'money' AS _set,
            (SELECT COUNT(*) FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID AND b.`Active` = 1) AS `Accounts`,
            DATE_FORMAT(mylast, '%Y-%m-%d') AS `LastImport`, IF(mylast IS NULL, NULL, DATEDIFF(mytoday, DATE(mylast))) AS `LastImportDays`,
            (SELECT COUNT(*) FROM `BankTransactions` t WHERE t.`ClubID` = _ClubID AND t.`Status` IN ('suggested', 'unmatched')) AS `LinesWaiting`,
            (SELECT COUNT(*) FROM `TreasuryEntries` e WHERE e.`ClubID` = _ClubID AND e.`Status` = 'suggested') AS `EntriesSuggested`;
        SELECT 'lastRun' AS _set, r.`RunID`, r.`Period`, r.`Status`, r.`Lines`, DATE_FORMAT(r.`IssuedAt`, '%Y-%m-%d') AS `IssuedOn`
            FROM `ChargeRuns` r WHERE r.`ClubID` = _ClubID
            ORDER BY r.`Period` DESC, r.`RunID` DESC LIMIT 1;
    END IF;

    -- the obligations, counts per kind (the board)
    IF mypres = 1 OR mytreas = 1 OR mysec = 1 THEN
        CALL `ObligationKindsVisibleFill`(mypres, mytreas, mysec);
        SELECT 'obligations' AS _set, k.`Code` AS `Kind`, k.`Source`, k.`Sensitive`,
            COUNT(o.`ObligationID`) AS `Open`,
            CAST(IFNULL(SUM(o.`DueDate` < mytoday), 0) AS UNSIGNED) AS `Overdue`,
            CAST(IFNULL(SUM(o.`DueDate` IS NULL OR o.`DueDate` <= mytoday + INTERVAL 30 DAY), 0) AS UNSIGNED) AS `DueSoon`,
            DATE_FORMAT(MIN(o.`DueDate`), '%Y-%m-%d') AS `NextDue`
            FROM `ObligationKinds` k
            INNER JOIN `tmpObKinds` t ON t.`Code` = k.`Code`
            INNER JOIN `Obligations` o ON o.`Kind` = k.`Code` AND o.`ClubID` = _ClubID AND o.`Status` = 'open'
            GROUP BY k.`Code`, k.`Source`, k.`Sensitive`, k.`SortOrder`
            ORDER BY k.`SortOrder`;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
