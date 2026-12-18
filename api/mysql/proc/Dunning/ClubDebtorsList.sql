USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDebtorsList`;
DELIMITER $$
CREATE PROCEDURE `ClubDebtorsList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED      -- 0 = every member; else the members now in that group
)
MyProc:BEGIN
    -- "DUŽNICI" (PLAN §4.6 step 4, §2.1; task 15): WHO OWES -- a member with something OVERDUE (the view
    -- MemberFeeState: FeeState warn | bad) -- AS FAR AS THE CALLER'S CLUB ROLE SEES IT. ONE OF THREE SHAPES; what a
    -- role may not see is NOT IN ITS ANSWER:
    --   full   the president, the treasurer: what is owed and overdue, since when (the oldest overdue due date)
    --          and how many days, "owes long" (bad), THE LAST REMINDER (its day and step, and how many went), the
    --          pause with ITS REASON (only these two see a reason)
    --   owes   the secretary: who owes -- names and groups, never an amount, a reminder or a pause
    --   icon   a coach, a team manager: the members NOW IN THEIR GROUPS who owe, with FeeState (owes | owes long:
    --          the club's warning step) -- the roster's icon, never an amount
    -- Former members who still owe are in `full` and `owes` (LeftDate set). At most 2000 rows, the longest owed first.
    -- Codes: 117001 no role in the club.
    -- Sets: my { View }, groups (the current season's groups, for the filter), debtors, totals { Debtors,
    --       OverdueCents, BalanceCents, Paused, OwesLong } (full only).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myview VARCHAR(5) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myview = IF(mypres = 1 OR mytreas = 1, 'full', IF(mysec = 1, 'owes', 'icon'));
    SELECT 'my' AS _set, myview AS `View`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`
        FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
          AND (myview <> 'icon' OR EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                           WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1))
        ORDER BY g.`Name`;
    IF myview = 'full' THEN
        SELECT 'debtors' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`LeftDate`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
            IFNULL((SELECT GROUP_CONCAT(mg.`GroupID` ORDER BY mg.`GroupID`) FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `GroupIDs`,
            fs.`BalanceCents`, fs.`OverdueCents`, fs.`OldestOverdue`, DATEDIFF(CURDATE(), fs.`OldestOverdue`) AS `DaysOverdue`, fs.`FeeState`, fs.`OwesLongDays`,
            (SELECT COUNT(*) FROM `Charges` c WHERE c.`MemberID` = m.`MemberID` AND c.`Kind` IN ('fee', 'opening') AND c.`Status` IN ('open', 'partly')
                AND c.`DueDate` < CURDATE()) AS `OverdueCharges`,
            (SELECT MAX(s.`RunDay`) FROM `DunningSent` s WHERE s.`MemberID` = m.`MemberID` AND s.`State` <> 'dropped') AS `LastReminderDay`,
            (SELECT s.`StepKey` FROM `DunningSent` s WHERE s.`MemberID` = m.`MemberID` AND s.`State` <> 'dropped'
                ORDER BY s.`RunDay` DESC, FIELD(s.`StepKey`, 'monthly', 'warning', 'after', 'before') LIMIT 1) AS `LastReminderStep`,
            (SELECT COUNT(DISTINCT s.`RunDay`, s.`StepKey`) FROM `DunningSent` s WHERE s.`MemberID` = m.`MemberID` AND s.`State` <> 'dropped') AS `Reminders`,
            p.`PauseID`, p.`Until` AS `PauseUntil`, p.`Reason` AS `PauseReason`
            FROM `MemberFeeState` fs
            INNER JOIN `ClubMembers` m ON m.`MemberID` = fs.`MemberID`
            LEFT JOIN `DunningPauses` p ON p.`PauseID` = (SELECT MAX(x.`PauseID`) FROM `DunningPauses` x
                                                         WHERE x.`MemberID` = m.`MemberID` AND x.`EndedAt` IS NULL AND x.`Until` >= CURDATE())
            WHERE fs.`ClubID` = _ClubID AND fs.`FeeState` <> 'ok'
              AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL))
            ORDER BY fs.`OldestOverdue`, m.`Surname`, m.`Name`
            LIMIT 2000;
        SELECT 'totals' AS _set, COUNT(*) AS `Debtors`, CAST(IFNULL(SUM(fs.`OverdueCents`), 0) AS SIGNED) AS `OverdueCents`,
            CAST(IFNULL(SUM(fs.`BalanceCents`), 0) AS SIGNED) AS `BalanceCents`, CAST(IFNULL(SUM(fs.`FeeState` = 'bad'), 0) AS UNSIGNED) AS `OwesLong`,
            CAST(IFNULL(SUM(EXISTS (SELECT 1 FROM `DunningPauses` x WHERE x.`MemberID` = fs.`MemberID` AND x.`EndedAt` IS NULL AND x.`Until` >= CURDATE())), 0) AS UNSIGNED) AS `Paused`
            FROM `MemberFeeState` fs
            WHERE fs.`ClubID` = _ClubID AND fs.`FeeState` <> 'ok'
              AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = fs.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL));
    ELSEIF myview = 'owes' THEN
        SELECT 'debtors' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`LeftDate`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
            1 AS `Owes`
            FROM `MemberFeeState` fs
            INNER JOIN `ClubMembers` m ON m.`MemberID` = fs.`MemberID`
            WHERE fs.`ClubID` = _ClubID AND fs.`FeeState` <> 'ok'
              AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL))
            ORDER BY m.`Surname`, m.`Name`
            LIMIT 2000;
    ELSE
        SELECT 'debtors' AS _set, m.`MemberID`, m.`Name`, m.`Surname`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
            fs.`FeeState`
            FROM `MemberFeeState` fs
            INNER JOIN `ClubMembers` m ON m.`MemberID` = fs.`MemberID`
            WHERE fs.`ClubID` = _ClubID AND fs.`FeeState` <> 'ok' AND m.`LeftDate` IS NULL
              AND EXISTS (SELECT 1 FROM `MemberGroups` mg
                          INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = mg.`GroupID`
                          INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                          WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1
                            AND (IFNULL(_GroupID, 0) = 0 OR mg.`GroupID` = _GroupID))
            ORDER BY m.`Surname`, m.`Name`
            LIMIT 2000;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
