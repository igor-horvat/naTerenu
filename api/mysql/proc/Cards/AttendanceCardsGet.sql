USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceCardsGet`;
DELIMITER $$
CREATE PROCEDURE `AttendanceCardsGet`(
    IN _UserID     INT UNSIGNED,
    IN _EventID    INT UNSIGNED,
    IN _OccurDate  DATE              -- the occurrence (its ORIGINAL day)
)
MyProc:BEGIN
    -- THE CARDS A COACH'S PHONE CHECKS AT CHECK-IN (PLAN §4.23 steps 4-6; task 78: GET /events/:id/attendance/cards):
    -- WHO is the sheet's reader (AttendanceAccessCheck: the board; a coach -- a team manager -- of one of the event's
    -- groups; 117721 for anybody else). For the members of that sheet only (the occurrence's list and whoever is already
    -- on the sheet, a guest too) -- never the club's other members:
    --   cards      their ACTIVE cards with SecretEnc (the API decrypts the keys into this answer only): the phone keeps
    --              them and checks a code with no signal (cardRules.ts verifyCode, the app's utils/cardCode.ts)
    --   cancelled  their cards cancelled in the last 400 days, WITHOUT a key: a code of one reads "ponistena", not "nepoznata"
    --   fees       WHETHER THE FEE IS PAID, ONLY AS THE CALLER SEES IT TODAY (ClubMembersList's rule; PLAN §2.1): the
    --              treasurer FeeState; the president and the secretary `Owes` 0 | 1; a coach / team manager FeeState as
    --              one icon for the members on the list of A GROUP THEY COACH (a joint training's other group, a guest:
    --              nothing). The
    --              phone shows it small on the coach's screen; never in the sound or the big yes / no.
    --   my         CanWrite / WriteCode (AttendanceAccessCheck's), Fees ('state' | 'owes'), ServerTime (UTC)
    -- Nothing medical here: the scan shows the medical dot exactly as the sheet does (task 20's logged look, once per
    -- opening). Sets: my, cards, cancelled, fees.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfees VARCHAR(10) DEFAULT 'state';
    DECLARE myuntil DATE DEFAULT NULL;
    CALL `AttendanceAccessCheck`(_UserID, _EventID, _OccurDate, mycode, myclub, myboard, mywc, myuntil);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET myfees = IF(mytreas = 1, 'state', IF(mypres = 1 OR mysec = 1, 'owes', 'state'));
    CALL `EventOccMembersFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpCardSheet`;
    CREATE TEMPORARY TABLE `tmpCardSheet` (
        `MemberID`  int(11) UNSIGNED NOT NULL,
        `OnList`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `GroupID`   int(11) UNSIGNED NULL,
        PRIMARY KEY (`MemberID`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpCardSheet` (`MemberID`, `OnList`, `GroupID`) SELECT om.`MemberID`, 1, om.`GroupID` FROM `tmpOccMembers` om;
    INSERT IGNORE INTO `tmpCardSheet` (`MemberID`, `OnList`)
        SELECT a.`MemberID`, 0 FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`Kind` = 'member';
    SELECT 'my' AS _set, IF(mywc = 0, 1, 0) AS `CanWrite`, mywc AS `WriteCode`, myfees AS `Fees`,
        DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS `ServerTime`;
    SELECT 'cards' AS _set, k.`CardID`, k.`MemberID`, k.`Kind`, k.`Ref`, k.`SecretEnc`, k.`PrintNo`
        FROM `tmpCardSheet` x
        INNER JOIN `MemberCards` k ON k.`MemberID` = x.`MemberID` AND k.`ClubID` = myclub AND k.`Status` = 'active'
        ORDER BY k.`MemberID`, k.`Kind`;
    SELECT 'cancelled' AS _set, k.`MemberID`, k.`Kind`, k.`Ref`, DATE_FORMAT(k.`CancelledAt`, '%Y-%m-%d') AS `CancelledAt`
        FROM `tmpCardSheet` x
        INNER JOIN `MemberCards` k ON k.`MemberID` = x.`MemberID` AND k.`ClubID` = myclub AND k.`Status` = 'cancelled'
                                  AND k.`CancelledAt` > NOW() - INTERVAL 400 DAY
        ORDER BY k.`CardID` DESC
        LIMIT 2000;
    IF myfees = 'owes' THEN
        SELECT 'fees' AS _set, x.`MemberID`, IF(IFNULL(fs.`FeeState`, 'ok') <> 'ok', 1, 0) AS `Owes`
            FROM `tmpCardSheet` x LEFT JOIN `MemberFeeState` fs ON fs.`MemberID` = x.`MemberID`;
    ELSE
        SELECT 'fees' AS _set, x.`MemberID`, IFNULL(fs.`FeeState`, 'ok') AS `FeeState`
            FROM `tmpCardSheet` x LEFT JOIN `MemberFeeState` fs ON fs.`MemberID` = x.`MemberID`
            WHERE mytreas = 1
               OR (x.`OnList` = 1 AND EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                              WHERE gc.`GroupID` = x.`GroupID` AND r.`UserID` = _UserID AND r.`ClubID` = myclub AND r.`Active` = 1
                                                AND r.`Role` IN ('coach', 'team_manager')));
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpCardSheet`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
