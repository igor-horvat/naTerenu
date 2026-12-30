USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceSheetGet`;
DELIMITER $$
CREATE PROCEDURE `AttendanceSheetGet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE
)
MyProc:BEGIN
    -- ONE OCCURRENCE'S ATTENDANCE SHEET (PLAN §4.8 step 1; task 17), opened from "Danas": the roster with each player's
    -- RSVP, what is marked, the coaches, the counts and the change log. (The medical icon is NOT here: it is a logged look of
    -- its own, MedicalEventStatus -- GET /medical/events/:id, task 20 -- read once when the sheet is opened.)
    -- WHO: AttendanceAccessCheck's READ (the board; a coach / team manager of one of its groups); `my` says whether the
    -- caller may WRITE now and why not (WriteCode), and until when a coach may change it.
    --   players   everybody on the occurrence's list (EventOccMembersFill: the stays of its groups that day), then the
    --             rows that are not on it any more (a GUEST, or a member moved since: OnList 0). Before a save the screen
    --             pre-fills an RSVP "no" as excused with its reason (Suggest), as "Svi prisutni" will save it.
    --   coaches   the club's coaches and team managers now (OfGroup 1: of one of the event's groups), and whoever is
    --             ticked on the sheet already
    --   changes   every AttendanceChanges row of this sheet (who, old -> new, the tap and the server's time)
    -- A coach sees no OIB, no contact, no amount (PLAN §5.12): names, the member number, the group only.
    -- Codes: 117721 (403) | 117707.
    -- Sets: occurrence, my, players, coaches, counts, changes.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE myuntil DATE DEFAULT NULL;
    DECLARE mymarked, mylisted INT DEFAULT 0;
    CALL `AttendanceAccessCheck`(_UserID, _EventID, _OccurDate, mycode, myclub, myboard, mywc, myuntil);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccMembersFill`();
    SELECT COUNT(*) INTO mylisted FROM `tmpOccMembers`;
    SELECT COUNT(*) INTO mymarked FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`Kind` = 'member';
    SELECT 'occurrence' AS _set, o.`EventID`, o.`OccurDate`, e.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, e.`Kind`, e.`Title`,
        DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(o.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
        DATE_FORMAT(o.`StartUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `StartUtc`, o.`Cancelled`, o.`CancelReason`, IFNULL(p.`Name`, o.`PlaceText`) AS `Place`, e.`RsvpOn`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = o.`EventID`) AS `GroupNames`
        FROM `tmpEventOcc` o INNER JOIN `Events` e ON e.`EventID` = o.`EventID` INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
        LEFT JOIN `Places` p ON p.`PlaceID` = o.`PlaceID`;
    SELECT 'my' AS _set, IF(mywc = 0, 1, 0) AS `CanWrite`, mywc AS `WriteCode`, myboard AS `IsBoard`, myuntil AS `Until`,
        IF(mymarked > 0, 1, 0) AS `Taken`,
        (SELECT DATE_FORMAT(MIN(a.`CreatedAt`), '%Y-%m-%d %H:%i') FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate) AS `FirstSavedAt`,
        (SELECT c.`ManagersTakeAttendance` FROM `Clubs` c WHERE c.`ClubID` = myclub) AS `ManagersTakeAttendance`;
    -- who is on the sheet: the list, then rows that are not on it (INSERT IGNORE: a temporary table is read once a statement)
    DROP TEMPORARY TABLE IF EXISTS `tmpAttSheet`;
    CREATE TEMPORARY TABLE `tmpAttSheet` (`MemberID` int(11) UNSIGNED NOT NULL, `GroupID` int(11) UNSIGNED NULL, `OnList` tinyint(1) UNSIGNED NOT NULL,
        PRIMARY KEY (`MemberID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpAttSheet` (`MemberID`, `GroupID`, `OnList`) SELECT om.`MemberID`, om.`GroupID`, 1 FROM `tmpOccMembers` om;
    INSERT IGNORE INTO `tmpAttSheet` (`MemberID`, `GroupID`, `OnList`)
        SELECT a2.`MemberID`, a2.`GroupID`, 0 FROM `Attendance` a2 WHERE a2.`EventID` = _EventID AND a2.`OccurDate` = _OccurDate AND a2.`Kind` = 'member';
    SELECT 'players' AS _set, x.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, x.`GroupID`, g.`Name` AS `GroupName`, x.`OnList`,
        IFNULL(a.`Guest`, 0) AS `Guest`, r.`Answer` AS `Rsvp`, r.`Reason` AS `RsvpReason`,
        a.`Status`, a.`Reason`, a.`FromRsvp`, CONCAT(LEFT(DATE_FORMAT(a.`MarkedAt`, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS `MarkedAt`, a.`ByName`,
        IF(a.`AttendanceID` IS NULL AND r.`Answer` = 'no', 'excused', NULL) AS `Suggest`, a.`Via`, a.`ScanMark`
        FROM `tmpAttSheet` x
        INNER JOIN `ClubMembers` m ON m.`MemberID` = x.`MemberID`
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = x.`GroupID`
        LEFT JOIN `Attendance` a ON a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` = x.`MemberID`
        LEFT JOIN `EventReplies` r ON r.`EventID` = _EventID AND r.`OccurDate` = _OccurDate AND r.`MemberID` = x.`MemberID`
        ORDER BY x.`OnList` DESC, m.`Surname`, m.`Name`, m.`MemberID`;
    SELECT 'coaches' AS _set, y.`UserID`, y.`Name`, y.`Role`, y.`OfGroup`, a.`Status`, CONCAT(LEFT(DATE_FORMAT(a.`MarkedAt`, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS `MarkedAt`
        FROM (
            SELECT r.`UserID`, LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) AS `Name`,
                IF(SUM(r.`Role` = 'coach') > 0, 'coach', 'team_manager') AS `Role`,
                IF(EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
                               INNER JOIN `ClubRoles` r2 ON r2.`ClubRoleID` = gc.`ClubRoleID`
                               WHERE eg.`EventID` = _EventID AND r2.`UserID` = r.`UserID` AND r2.`ClubID` = myclub AND r2.`Active` = 1), 1, 0) AS `OfGroup`
            FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
            WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
            GROUP BY r.`UserID`, u.`Name`, u.`Surname`
            UNION ALL
            SELECT a3.`CoachUserID`, a3.`CoachName`, 'coach', 0 FROM `Attendance` a3
                WHERE a3.`EventID` = _EventID AND a3.`OccurDate` = _OccurDate AND a3.`Kind` = 'coach'
                  AND (a3.`CoachUserID` IS NULL OR NOT EXISTS (SELECT 1 FROM `ClubRoles` r3 WHERE r3.`ClubID` = myclub AND r3.`UserID` = a3.`CoachUserID`
                                                                AND r3.`Active` = 1 AND r3.`Role` IN ('coach', 'team_manager')))
        ) y
        LEFT JOIN `Attendance` a ON a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`Kind` = 'coach'
                                AND (a.`CoachUserID` = y.`UserID` OR (y.`UserID` IS NULL AND a.`CoachUserID` IS NULL AND a.`CoachName` = y.`Name`))
        ORDER BY y.`OfGroup` DESC, y.`Name`;
    SELECT 'counts' AS _set, mylisted AS `Listed`, CAST(mymarked AS UNSIGNED) AS `Marked`,
        CAST(IFNULL(SUM(a.`Kind` = 'member' AND a.`Status` = 'present'), 0) AS UNSIGNED) AS `Present`,
        CAST(IFNULL(SUM(a.`Kind` = 'member' AND a.`Status` = 'late'), 0) AS UNSIGNED) AS `Late`,
        CAST(IFNULL(SUM(a.`Kind` = 'member' AND a.`Status` = 'excused'), 0) AS UNSIGNED) AS `Excused`,
        CAST(IFNULL(SUM(a.`Kind` = 'member' AND a.`Status` = 'absent'), 0) AS UNSIGNED) AS `Absent`,
        CAST(IFNULL(SUM(a.`Kind` = 'member' AND a.`Guest` = 1), 0) AS UNSIGNED) AS `Guests`,
        CAST(IFNULL(SUM(a.`Kind` = 'coach' AND a.`Status` = 'present'), 0) AS UNSIGNED) AS `CoachesPresent`
        FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate;
    SELECT 'changes' AS _set, ch.`ChangeID`, a.`Kind`, a.`MemberID`, a.`CoachUserID`,
        IF(a.`Kind` = 'coach', a.`CoachName`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`))) AS `Who`,
        ch.`OldStatus`, ch.`NewStatus`, ch.`OldReason`, ch.`NewReason`, ch.`ByName`, ch.`AfterDays`, ch.`Outcome`, ch.`Via`, ch.`PrevByName`,
        IF(ch.`PrevMarkedAt` IS NULL, NULL, CONCAT(LEFT(DATE_FORMAT(ch.`PrevMarkedAt`, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z')) AS `PrevMarkedAt`,
        CONCAT(LEFT(DATE_FORMAT(ch.`TappedAt`, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS `TappedAt`, DATE_FORMAT(ch.`ChangedAt`, '%Y-%m-%d %H:%i') AS `ChangedAt`
        FROM `AttendanceChanges` ch
        INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = a.`MemberID`
        WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate
        ORDER BY ch.`ChangeID` DESC
        LIMIT 500;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttSheet`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
