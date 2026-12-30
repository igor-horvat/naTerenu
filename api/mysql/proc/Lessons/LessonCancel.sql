USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonCancel`;
DELIMITER $$
CREATE PROCEDURE `LessonCancel`(
    IN _UserID   INT UNSIGNED,
    IN _LessonID INT UNSIGNED,
    IN _MemberID INT UNSIGNED,          -- the player whose place goes; 0 = the whole lesson (staff), or my only player in it
    IN _Reason   VARCHAR(200),
    IN _Waive    TINYINT UNSIGNED       -- staff only: a late cancel of one player owes nothing
)
MyProc:BEGIN
    -- CANCEL A PRIVATE LESSON (PLAN §4.19 steps 4-5; task 72).
    --   a member's adults (own, or the child's FULL guardian; never a helper): THEIR player's place, until the club's time before the
    --     start (LessonSettings.CancelHours; after it 118097: the page shows the club's contact); the reason optional. The coach is
    --     told ('lesson_cancelled').
    --   the lesson's COACH or the board (president, treasurer, secretary): any time before the end, WITH A REASON (118068) -- the
    --     whole lesson (_MemberID 0: the club cancels, NOBODY OWES, every pack lesson is given back) or one player's place (the
    --     club's late rule inside the window, unless waived). Every cancelled player's own account, every full guardian of a child
    --     and the booker are told ('lesson_cancelled' and a push; ClubSendCheck 'parents').
    -- THE MONEY (lessonRules.ts cancelOwes is the twin): in time, or by the club, nothing is owed and a pack lesson comes back; late,
    -- the rule -- none (nothing, the pack lesson back), half (half the frozen price; a pack lesson stays used), all (the whole
    -- price; a pack lesson stays used). The player's own charge follows in the same transaction (LessonPlayerBill). When nobody is
    -- left the lesson is cancelled and its slot is free again (and its court holds again for the next booking of the slot).
    -- Codes: 118096 no such lesson for you | 117003 | 117004 | 118068 the reason | 118097 too late | 118098 cancelled or over.
    -- Sets: lesson { LessonID, ClubID, Status, Cancelled, Late, Slips }, alerts.
    DECLARE myclub, mycoachid, myplace INT UNSIGNED DEFAULT 0;
    DECLARE mylstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystartl, myendl, mynow DATETIME;
    DECLARE mytypename VARCHAR(60) DEFAULT '';
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff, mymine TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mymember INT UNSIGNED DEFAULT IFNULL(_MemberID, 0);
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 200);
    DECLARE mybillat, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue, mycancelh SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mynoshow INT UNSIGNED DEFAULT 0;
    DECLARE mylate, mywhole, mywaive TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylp, myslips, myn, mycancelled INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(100) DEFAULT '';
    DECLARE mycourt VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mysend INT DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE mywhen VARCHAR(60) DEFAULT '';
    DECLARE myforname VARCHAR(100) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT l.`ClubID`, IFNULL(l.`CoachUserID`, 0), IFNULL(l.`PlaceID`, 0), l.`Status`, l.`StartLocal`, l.`EndLocal`, l.`TypeName`
        INTO myclub, mycoachid, myplace, mylstatus, mystartl, myendl, mytypename
        FROM `Lessons` l WHERE l.`LessonID` = IFNULL(_LessonID, 0) LIMIT 1;
    IF mylstatus IS NULL THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET mystaff = IF(myfound = 1 AND (mypres = 1 OR mytreas = 1 OR mysec = 1 OR (mycoach = 1 AND mycoachid = _UserID)), 1, 0);
    IF mymember = 0 AND mystaff = 0 THEN
        -- a member's adult without a player named: their only player in the lesson
        CALL `BookingMyMembersFill`(_UserID, myclub);
        SELECT MIN(lp.`MemberID`), COUNT(*) INTO mymember, myn FROM `LessonPlayers` lp INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = lp.`MemberID`
            WHERE lp.`LessonID` = _LessonID AND lp.`Live` = 1 AND tm.`Level` IN ('own', 'full');
        IF myn <> 1 THEN
            SET mymember = 0;
        END IF;
    END IF;
    IF mymember > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
        SET mymine = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
        IF NOT EXISTS (SELECT 1 FROM `LessonPlayers` lp WHERE lp.`LessonID` = _LessonID AND lp.`MemberID` = mymember AND lp.`Live` = 1) THEN
            SET mymine = 0;
            IF mystaff = 0 THEN
                SELECT 118096 AS exit_code; LEAVE MyProc;
            END IF;
            SELECT 118098 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF mystaff = 0 AND mymine = 0 THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: a booked lesson may always be cancelled
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    IF mylstatus <> 'booked' OR myendl <= mynow THEN
        SELECT 118098 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LessonSettingsRead`(myclub, mybillat, mydue, mycancelh, mylaterule, mynoshow);
    SET mylate = IF(mystartl - INTERVAL mycancelh HOUR <= mynow, 1, 0);
    IF mystaff = 0 AND mylate = 1 THEN
        SELECT 118097 AS exit_code; LEAVE MyProc;
    END IF;
    -- the staff cancelling somebody else's place say why (their own child's, as a member does)
    IF mystaff = 1 AND mymine = 0 AND CHAR_LENGTH(myreason) < 3 THEN
        SELECT 118068 AS exit_code; LEAVE MyProc;
    END IF;
    SET mywhole = IF(mystaff = 1 AND IFNULL(_MemberID, 0) = 0, 1, 0);
    SET mywaive = IF(mystaff = 1 AND (IFNULL(_Waive, 0) = 1 OR mywhole = 1), 1, 0);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT p.`Name` INTO mycourt FROM `Places` p WHERE p.`PlaceID` = myplace;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonOut`;
    CREATE TEMPORARY TABLE `tmpLessonOut` (
        `LessonPlayerID` int UNSIGNED NOT NULL PRIMARY KEY,
        `MemberID`       int UNSIGNED NULL DEFAULT NULL,
        `BookedByUserID` int UNSIGNED NULL DEFAULT NULL
    ) ENGINE=MEMORY;
    START TRANSACTION;
    SELECT s.`SlotID` INTO myn FROM `Lessons` l INNER JOIN `LessonSlots` s ON s.`SlotID` = l.`SlotID` WHERE l.`LessonID` = _LessonID FOR UPDATE;
    INSERT INTO `tmpLessonOut` (`LessonPlayerID`, `MemberID`, `BookedByUserID`)
        SELECT lp.`LessonPlayerID`, lp.`MemberID`, lp.`BookedByUserID` FROM `LessonPlayers` lp
        WHERE lp.`LessonID` = _LessonID AND lp.`Live` = 1 AND (mywhole = 1 OR lp.`MemberID` = mymember);
    SELECT COUNT(*) INTO mycancelled FROM `tmpLessonOut`;
    -- what each owes now: in time, by the club or waived nothing (the pack lesson back); late the rule
    UPDATE `LessonPlayers` lp INNER JOIN `tmpLessonOut` t ON t.`LessonPlayerID` = lp.`LessonPlayerID`
        SET lp.`Status` = 'cancelled', lp.`Live` = NULL, lp.`CancelledAt` = UTC_TIMESTAMP(),
            lp.`CancelledBy` = IF(mymine = 1 AND mywhole = 0, 'member', 'staff'),
            lp.`CancelledByUserID` = _UserID, lp.`CancelledByName` = IFNULL(myname, ''), lp.`CancelReason` = myreason,
            lp.`CancelLate` = IF(mylate = 1 AND mywaive = 0, 1, 0),
            lp.`BillCents` = IF(mylate = 0 OR mywaive = 1 OR mylaterule = 'none' OR lp.`PackID` IS NOT NULL, 0,
                               IF(mylaterule = 'half', (lp.`PriceCents` + 1) DIV 2, lp.`PriceCents`));
    UPDATE `LessonPacks` pk INNER JOIN `LessonPlayers` lp ON lp.`PackID` = pk.`PackID`
        INNER JOIN `tmpLessonOut` t ON t.`LessonPlayerID` = lp.`LessonPlayerID`
        SET pk.`Used` = pk.`Used` - 1
        WHERE pk.`Used` > 0 AND (mylate = 0 OR mywaive = 1 OR mylaterule = 'none');
    SET mylp = IFNULL((SELECT MIN(t.`LessonPlayerID`) FROM `tmpLessonOut` t), 0);
    WHILE mylp > 0 DO
        CALL `LessonPlayerBill`(mylp, _UserID, IFNULL(myname, ''),
            LEFT(CONCAT('Sat otkazan', IF(mylate = 1 AND mywaive = 0, ' kasno', ''), IF(myreason = '', '', CONCAT(': ', myreason))), 300), myn);
        SET myslips = myslips + myn;
        SET mylp = IFNULL((SELECT MIN(t.`LessonPlayerID`) FROM `tmpLessonOut` t WHERE t.`LessonPlayerID` > mylp), 0);
    END WHILE;
    IF NOT EXISTS (SELECT 1 FROM `LessonPlayers` lp WHERE lp.`LessonID` = _LessonID AND lp.`Live` = 1) THEN
        UPDATE `Lessons` SET `Status` = 'cancelled', `Live` = NULL, `CancelledAt` = UTC_TIMESTAMP(), `CancelledByUserID` = _UserID,
                `CancelledByName` = IFNULL(myname, ''), `CancelReason` = myreason
            WHERE `LessonID` = _LessonID;
    END IF;
    -- who is told
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    IF mysend = 0 THEN
        SET mywhen = CONCAT(ELT(WEEKDAY(mystartl) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(mystartl, '%e.%c. %H:%i'));
        IF mystaff = 1 AND NOT (mymine = 1 AND mywhole = 0) THEN
            SET myhr = LEFT(CONCAT('Sat je otkazan: ', mytypename, ', ', mywhen, IF(IFNULL(mycourt, '') = '', '', CONCAT(' (', mycourt, ')')),
                       IF(myreason = '', '', CONCAT(' – ', myreason))), 255);
            SET myen = LEFT(CONCAT('Lesson cancelled: ', mytypename, ', ', ELT(WEEKDAY(mystartl) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ',
                       DAY(mystartl), ' ', ELT(MONTH(mystartl), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ',
                       DATE_FORMAT(mystartl, '%H:%i'), IF(IFNULL(mycourt, '') = '', '', CONCAT(' (', mycourt, ')')),
                       IF(myreason = '', '', CONCAT(' – ', myreason))), 255);
            -- the booker, the player's own account, every full guardian (rule 2: a child's lesson reaches all of them); a temporary
            -- table is read once per statement, so the list is built in three
            DROP TEMPORARY TABLE IF EXISTS `tmpLessonTell`;
            CREATE TEMPORARY TABLE `tmpLessonTell` (`UserID` int UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
            INSERT IGNORE INTO `tmpLessonTell` (`UserID`)
                SELECT t.`BookedByUserID` FROM `tmpLessonOut` t WHERE t.`BookedByUserID` IS NOT NULL;
            INSERT IGNORE INTO `tmpLessonTell` (`UserID`)
                SELECT p.`UserID` FROM `tmpLessonOut` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
                INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` WHERE p.`UserID` IS NOT NULL;
            INSERT IGNORE INTO `tmpLessonTell` (`UserID`)
                SELECT g.`AdultUserID` FROM `tmpLessonOut` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
                INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` WHERE g.`EndedAt` IS NULL AND g.`Level` = 'full';
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT u.`UserID`, _UserID, 'lesson_cancelled', _LessonID, IF(u.`LangID` = 5, myhr, myen)
                FROM `tmpLessonTell` k INNER JOIN `Users` u ON u.`UserID` = k.`UserID`
                WHERE u.`DeletedAt` IS NULL AND u.`Activity` = 1 AND u.`UserID` <> _UserID;
            DROP TEMPORARY TABLE IF EXISTS `tmpLessonTell`;
        ELSEIF mycoachid <> _UserID THEN
            SELECT lp.`ForName` INTO myforname FROM `LessonPlayers` lp INNER JOIN `tmpLessonOut` t ON t.`LessonPlayerID` = lp.`LessonPlayerID` LIMIT 1;
            SET myhr = LEFT(CONCAT('Otkazan sat: ', myforname, ', ', mytypename, ', ', mywhen), 255);
            SET myen = LEFT(CONCAT('Lesson cancelled: ', myforname,
                       ', ', mytypename, ', ', ELT(WEEKDAY(mystartl) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ',
                       DAY(mystartl), ' ', ELT(MONTH(mystartl), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ',
                       DATE_FORMAT(mystartl, '%H:%i')), 255);
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT u.`UserID`, _UserID, 'lesson_cancelled', _LessonID, IF(u.`LangID` = 5, myhr, myen)
                FROM `Users` u WHERE u.`UserID` = mycoachid AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
        END IF;
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonOut`;
    SELECT 'lesson' AS _set, l.`LessonID`, l.`ClubID`, l.`Status`, mycancelled AS `Cancelled`, IF(mylate = 1 AND mywaive = 0, 1, 0) AS `Late`,
           myslips AS `Slips`
        FROM `Lessons` l WHERE l.`LessonID` = _LessonID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'lesson_cancelled' AND n.`RefID` = _LessonID AND n.`FromUserID` <=> _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
