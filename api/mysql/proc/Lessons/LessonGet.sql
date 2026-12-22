USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonGet`;
DELIMITER $$
CREATE PROCEDURE `LessonGet`(
    IN _UserID   INT UNSIGNED,
    IN _LessonID INT UNSIGNED
)
MyProc:BEGIN
    -- A PRIVATE LESSON'S PAGE (PLAN §4.19 steps 4-7; task 72). WHO: the lesson's coach and the board (president, treasurer,
    -- secretary) -- every player --, and a player's adults (own, or a child's FULL guardian; a helper never: 118096) -- THEIR players
    -- only, never another family's name (a lesson for 2-4 players shows them the seats). What they may do is in my: CanCancel (a
    -- member's adult, until the club's time), CancelUntil, CanCancelAny (the coach and the board, with a reason), CanMark (the
    -- coach, the president or the secretary, once it started). The club's contact is there for "too late to cancel". The players'
    -- money (their price, what they owe, the pack's count) for their adults and the coach and the board; the charges' rows only
    -- for the adults (the member's own account) and the treasurer and the president, as a booking's.
    -- Codes: 118096 no such lesson for you.
    -- Sets: lesson { LessonID, ClubID, CoachUserID, CoachName, TypeName, Minutes, MaxPlayers, PlaceID, PlaceName, StartLocal,
    --       EndLocal, Status, CancelReason, CancelledByName, Started, Over, Seats }, my { Staff, IsCoach, CanCancel, CancelUntil,
    --       CanCancelAny, CanMark, CancelHours, LateCancel }, players [{ LessonPlayerID, MemberID, ForName, Status, Mine, Minor,
    --       Outcome, PackID, PackName, PackLeft, PriceCents, BillCents, CancelLate, CancelledBy, CancelReason }], club { ClubID,
    --       ClubName, ContactPhone, ContactEmail }, charges.
    DECLARE myclub, mycoachid INT UNSIGNED DEFAULT 0;
    DECLARE mylstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystartl, myendl, mynow DATETIME;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff, myiscoach, mymine, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mybillat, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue, mycancelh SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mynoshow INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT l.`ClubID`, IFNULL(l.`CoachUserID`, 0), l.`Status`, l.`StartLocal`, l.`EndLocal`
        INTO myclub, mycoachid, mylstatus, mystartl, myendl
        FROM `Lessons` l WHERE l.`LessonID` = IFNULL(_LessonID, 0) LIMIT 1;
    IF mylstatus IS NULL THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET myiscoach = IF(myfound = 1 AND mycoach = 1 AND mycoachid = _UserID, 1, 0);
    SET mystaff = IF(myfound = 1 AND (mypres = 1 OR mytreas = 1 OR mysec = 1 OR myiscoach = 1), 1, 0);
    CALL `BookingMyMembersFill`(_UserID, myclub);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    SET mymine = IF(EXISTS (SELECT 1 FROM `LessonPlayers` lp INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = lp.`MemberID`
                            WHERE lp.`LessonID` = _LessonID), 1, 0);
    IF mystaff = 0 AND mymine = 0 THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    SET mytoday = DATE(mynow);
    SET mymoney = IF(mymine = 1 OR mypres = 1 OR mytreas = 1, 1, 0);
    CALL `LessonSettingsRead`(myclub, mybillat, mydue, mycancelh, mylaterule, mynoshow);
    SELECT 'lesson' AS _set, l.`LessonID`, l.`ClubID`, l.`CoachUserID`, l.`CoachName`, l.`TypeName`, l.`Minutes`, l.`MaxPlayers`, l.`PlaceID`,
           IFNULL(p.`Name`, '') AS `PlaceName`, DATE_FORMAT(l.`StartLocal`, '%Y-%m-%d %H:%i:%s') AS `StartLocal`,
           DATE_FORMAT(l.`EndLocal`, '%Y-%m-%d %H:%i:%s') AS `EndLocal`, l.`Status`, l.`CancelReason`, l.`CancelledByName`,
           IF(l.`StartLocal` <= mynow, 1, 0) AS `Started`, IF(l.`EndLocal` <= mynow, 1, 0) AS `Over`,
           l.`MaxPlayers` - (SELECT COUNT(*) FROM `LessonPlayers` x WHERE x.`LessonID` = l.`LessonID` AND x.`Live` = 1) AS `Seats`
        FROM `Lessons` l LEFT JOIN `Places` p ON p.`PlaceID` = l.`PlaceID`
        WHERE l.`LessonID` = _LessonID;
    SELECT 'my' AS _set, mystaff AS `Staff`, myiscoach AS `IsCoach`,
           IF(mylstatus = 'booked' AND mystartl - INTERVAL mycancelh HOUR > mynow
              AND EXISTS (SELECT 1 FROM `LessonPlayers` lp INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = lp.`MemberID`
                          WHERE lp.`LessonID` = _LessonID AND lp.`Live` = 1), 1, 0) AS `CanCancel`,
           DATE_FORMAT(mystartl - INTERVAL mycancelh HOUR, '%Y-%m-%d %H:%i:%s') AS `CancelUntil`,
           IF(mystaff = 1 AND mylstatus = 'booked' AND myendl > mynow, 1, 0) AS `CanCancelAny`,
           IF((myiscoach = 1 OR mypres = 1 OR mysec = 1) AND mylstatus = 'booked' AND mystartl <= mynow, 1, 0) AS `CanMark`,
           mycancelh AS `CancelHours`, mylaterule AS `LateCancel`;
    SELECT 'players' AS _set, lp.`LessonPlayerID`, lp.`MemberID`, lp.`ForName`, lp.`Status`,
           IF(tm.`MemberID` IS NULL, 0, 1) AS `Mine`,
           IF(m.`BirthDate` IS NULL OR m.`BirthDate` > mytoday - INTERVAL 18 YEAR, 1, 0) AS `Minor`,
           lp.`Outcome`, lp.`PackID`, IF(mymoney = 1 OR mystaff = 1, pk.`Name`, NULL) AS `PackName`,
           IF(mymoney = 1 OR mystaff = 1, pk.`Lessons` - pk.`Used`, NULL) AS `PackLeft`,
           IF(mymoney = 1 OR mystaff = 1, lp.`PriceCents`, NULL) AS `PriceCents`, IF(mymoney = 1 OR mystaff = 1, lp.`BillCents`, NULL) AS `BillCents`,
           lp.`CancelLate`, lp.`CancelledBy`, lp.`CancelReason`
        FROM `LessonPlayers` lp
        LEFT JOIN `tmpBookMine` tm ON tm.`MemberID` = lp.`MemberID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID`
        LEFT JOIN `LessonPacks` pk ON pk.`PackID` = lp.`PackID`
        WHERE lp.`LessonID` = _LessonID AND (mystaff = 1 OR tm.`MemberID` IS NOT NULL)
        ORDER BY lp.`Status` = 'booked' DESC, lp.`LessonPlayerID`;
    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`ContactPhone`, c.`ContactEmail`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'charges' AS _set, lp.`MemberID`, ch.`ChargeID`, IF(ch.`ChargeID` = lp.`FeeChargeID`, 'noShow', 'lesson') AS `For`,
           ch.`PlanName`, ch.`AmountCents`, ch.`PaidCents`, ch.`Status`, DATE_FORMAT(ch.`DueDate`, '%Y-%m-%d') AS `DueDate`, ch.`Reference`
        FROM `LessonPlayers` lp
        LEFT JOIN `tmpBookMine` tm ON tm.`MemberID` = lp.`MemberID`
        INNER JOIN `Charges` ch ON ch.`ChargeID` IN (lp.`ChargeID`, lp.`FeeChargeID`)
        WHERE lp.`LessonID` = _LessonID AND (tm.`MemberID` IS NOT NULL OR mypres = 1 OR mytreas = 1)
        ORDER BY ch.`ChargeID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
