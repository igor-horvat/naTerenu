USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundStatusFill`;
DELIMITER $$
CREATE PROCEDURE `BackgroundStatusFill`(
    IN _ClubID INT UNSIGNED,
    IN _AsOf   DATE                 -- NULL = today (Zagreb)
)
MyProc:BEGIN
    -- sensitive-source: fills tmpBgStatus -- who needs a posebno uvjerenje, with the latest check's dates and an open ban -- for BackgroundList / BackgroundPersonSets (which log every look) and BackgroundRemindersRun (counts only)
    -- WHO NEEDS A CRIMINAL-RECORD CHECK, AND WHERE EACH STANDS (PLAN §4.13 steps 1, 2, 5; §9 question 17; task 21) -- THE
    -- ONE PLACE (backgroundRules.ts backgroundStatus is the twin). Into tmpBgStatus, one row per account:
    --   Why        coach | team_manager  an active role on a current group WITH MINORS (ClubMinorGroupsFill): by the role
    --              added                 on the president's list (BackgroundAdded: a volunteer, a driver, ...)
    --              volunteer             signed up or accepted on a volunteers' action with children (task 83, §4.28 step 4)
    --              former                neither, but with a check or an open ban in the club (kept on the list: not counted)
    --   Groups     the groups with minors of the role; AddedKind / BgPersonID the list's row
    --   CheckID, IssuedOn, NextCheckOn, DaysLeft   the latest ISSUED, CLEAR check (DaysLeft = NextCheckOn - the day)
    --   PendingID, ConsentOn, RequestedOn          a later check asked for and not issued yet
    --   Status     valid (more than 30 days left) | due (0..30) | expired (passed) | pending (asked for, while there is none
    --              valid) | missing (nothing); Icon ok | warn | bad
    --   BanID, BanKind   an open ChildWorkBan (pending | conviction)
    -- Internal: no result set.
    DECLARE myasof DATE DEFAULT IFNULL(_AsOf, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    CALL `ClubMinorGroupsFill`(_ClubID, myasof);
    DROP TEMPORARY TABLE IF EXISTS `tmpBgStatus`;
    CREATE TEMPORARY TABLE `tmpBgStatus` (
        `UserID`      INT UNSIGNED NOT NULL PRIMARY KEY,
        `PersonID`    INT UNSIGNED NULL,
        `Why`         VARCHAR(15) NOT NULL DEFAULT 'former',
        `Groups`      VARCHAR(300) NOT NULL DEFAULT '',
        `AddedKind`   VARCHAR(10) NULL,
        `BgPersonID`  INT UNSIGNED NULL,
        `CheckID`     INT UNSIGNED NULL,
        `IssuedOn`    DATE NULL,
        `NextCheckOn` DATE NULL,
        `DaysLeft`    INT NULL,
        `PendingID`   INT UNSIGNED NULL,
        `ConsentOn`   DATE NULL,
        `RequestedOn` DATE NULL,
        `Status`      VARCHAR(10) NOT NULL DEFAULT 'missing',
        `Icon`        VARCHAR(4) NOT NULL DEFAULT 'bad',
        `BanID`       INT UNSIGNED NULL,
        `BanKind`     VARCHAR(12) NULL
    ) ENGINE=MEMORY;
    -- 1. by the role: a coach or team manager of a current group with minors
    INSERT INTO `tmpBgStatus` (`UserID`, `Why`, `Groups`)
        SELECT r.`UserID`, IF(SUM(r.`Role` = 'coach') > 0, 'coach', 'team_manager'),
               LEFT(IFNULL(GROUP_CONCAT(DISTINCT g.`Name` ORDER BY g.`Name` SEPARATOR ', '), ''), 300)
        FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = gc.`GroupID` AND t.`Minors` = 1
        INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`
        GROUP BY r.`UserID`;
    -- 2. the president's list
    INSERT IGNORE INTO `tmpBgStatus` (`UserID`, `Why`)
        SELECT b.`UserID`, 'added' FROM `BackgroundAdded` b INNER JOIN `Users` u ON u.`UserID` = b.`UserID` AND u.`DeletedAt` IS NULL
        WHERE b.`ClubID` = _ClubID AND b.`EndedAt` IS NULL;
    UPDATE `tmpBgStatus` t INNER JOIN `BackgroundAdded` b ON b.`ClubID` = _ClubID AND b.`UserID` = t.`UserID` AND b.`EndedAt` IS NULL
        SET t.`AddedKind` = b.`Kind`, t.`BgPersonID` = b.`BgPersonID`;
    -- 2b. a volunteer on an action with children (task 83, PLAN §4.28 step 4; Zakon o volonterstvu čl. 10, 27(2)-(3)): signed up or
    --     accepted on an action of the club that is not cancelled and has not ended -- the member's own account or the account itself
    INSERT IGNORE INTO `tmpBgStatus` (`UserID`, `Why`)
        SELECT DISTINCT IFNULL(v.`UserID`, p.`UserID`), 'volunteer'
        FROM `VolunteerSignups` s
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID` AND a.`ClubID` = _ClubID AND a.`WithChildren` = 1 AND a.`Status` <> 'cancelled'
                   AND a.`EndsOn` >= myasof
        INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = IFNULL(v.`UserID`, p.`UserID`) AND u.`DeletedAt` IS NULL
        WHERE s.`ClubID` = _ClubID AND s.`Status` IN ('signed', 'accepted');
    -- 3. the others with a record here
    INSERT IGNORE INTO `tmpBgStatus` (`UserID`, `Why`)
        SELECT DISTINCT b.`UserID`, 'former' FROM `BackgroundChecks` b INNER JOIN `Users` u ON u.`UserID` = b.`UserID` AND u.`DeletedAt` IS NULL
        WHERE b.`ClubID` = _ClubID;
    INSERT IGNORE INTO `tmpBgStatus` (`UserID`, `Why`)
        SELECT DISTINCT w.`UserID`, 'former' FROM `ChildWorkBans` w INNER JOIN `Users` u ON u.`UserID` = w.`UserID` AND u.`DeletedAt` IS NULL
        WHERE w.`ClubID` = _ClubID AND w.`LiftedAt` IS NULL;
    UPDATE `tmpBgStatus` t INNER JOIN `Persons` p ON p.`UserID` = t.`UserID` SET t.`PersonID` = p.`PersonID`;
    -- 4. the latest issued, clear check; a later one asked for
    UPDATE `tmpBgStatus` t SET t.`CheckID` = (SELECT b.`BackgroundCheckID` FROM `BackgroundChecks` b
        WHERE b.`ClubID` = _ClubID AND b.`UserID` = t.`UserID` AND b.`IssuedOn` IS NOT NULL AND b.`Clear` = 1
        ORDER BY b.`IssuedOn` DESC, b.`BackgroundCheckID` DESC LIMIT 1);
    UPDATE `tmpBgStatus` t INNER JOIN `BackgroundChecks` b ON b.`BackgroundCheckID` = t.`CheckID`
        SET t.`IssuedOn` = b.`IssuedOn`, t.`NextCheckOn` = b.`NextCheckOn`, t.`DaysLeft` = IF(b.`NextCheckOn` IS NULL, NULL, DATEDIFF(b.`NextCheckOn`, myasof));
    UPDATE `tmpBgStatus` t SET t.`PendingID` = (SELECT b.`BackgroundCheckID` FROM `BackgroundChecks` b
        WHERE b.`ClubID` = _ClubID AND b.`UserID` = t.`UserID` AND b.`IssuedOn` IS NULL AND b.`BackgroundCheckID` > IFNULL(t.`CheckID`, 0)
        ORDER BY b.`BackgroundCheckID` DESC LIMIT 1);
    UPDATE `tmpBgStatus` t INNER JOIN `BackgroundChecks` b ON b.`BackgroundCheckID` = t.`PendingID`
        SET t.`ConsentOn` = b.`ConsentOn`, t.`RequestedOn` = b.`RequestedOn`;
    -- 5. the status
    UPDATE `tmpBgStatus` t SET t.`Status` = IF(t.`CheckID` IS NOT NULL,
            IF(t.`DaysLeft` IS NULL OR t.`DaysLeft` > 30, 'valid', IF(t.`PendingID` IS NOT NULL, 'pending', IF(t.`DaysLeft` < 0, 'expired', 'due'))),
            IF(t.`PendingID` IS NOT NULL, 'pending', 'missing'));
    UPDATE `tmpBgStatus` t SET t.`Icon` = CASE t.`Status` WHEN 'valid' THEN 'ok' WHEN 'due' THEN 'warn' WHEN 'pending' THEN 'warn' ELSE 'bad' END;
    -- 6. an open ban
    UPDATE `tmpBgStatus` t SET t.`BanID` = (SELECT w.`BanID` FROM `ChildWorkBans` w
        WHERE w.`ClubID` = _ClubID AND w.`UserID` = t.`UserID` AND w.`LiftedAt` IS NULL ORDER BY w.`BanID` DESC LIMIT 1);
    UPDATE `tmpBgStatus` t INNER JOIN `ChildWorkBans` w ON w.`BanID` = t.`BanID` SET t.`BanKind` = w.`Kind`;
END $$

DELIMITER ;
