USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonBook`;
DELIMITER $$
CREATE PROCEDURE `LessonBook`(
    IN _UserID      INT UNSIGNED,
    IN _SlotID      INT UNSIGNED,       -- the coach's free time
    IN _TypeID      INT UNSIGNED,
    IN _ForMemberID INT UNSIGNED,       -- for whom: my own record or my child's (full); staff: any current member
    IN _PackID      INT UNSIGNED,       -- 0, or a pack of that member and type to take the lesson from
    IN _OfferID     INT UNSIGNED        -- 0, or a pack of the type to BUY now and take the lesson from
)
MyProc:BEGIN
    -- BOOK A PRIVATE LESSON (PLAN §4.19 step 4; task 72): Moje › Privatni sati › Rezerviraj. WHO: for my own record, or my child's
    -- as a FULL guardian -- never as a helper (118103); the club's staff (president, treasurer, secretary, the slot's coach) for any
    -- current member (Source 'staff'). WHEN: the club active (ClubWriteCheck, ClubSendCheck 'parents'), the feature 'lessons' on,
    -- the coach still giving lessons, the slot open and not started. A MINOR (the record's birth date; none = a minor) is booked
    -- only with a coach who may take minors that day (LessonCoachMinorsOk: no ban, a clear current check; 118094 says none of it).
    -- ONE LESSON PER SLOT: the slot's row is LOCKED, the first player makes the lesson (the type's name, length and seats frozen),
    -- a lesson for 2-4 players takes the next players of THE SAME TYPE until it is full (118092), each paying their own.
    -- THE MONEY (step 5): a single lesson is the type's price per player, charged at booking or after it took place (LessonSettings
    -- BillAt; LessonPlayerBill); FROM A PACK nothing is charged and the pack's count goes down by one (a pack of the member, of this
    -- type, active, a lesson left, valid on the lesson's day: 118095); BUYING A PACK makes the pack and its ONE charge ('Paket 5 x
    -- Privatni sat 60 min') and takes this lesson from it. The coach gets a 'lesson_booked' alert and a push.
    -- Codes: 117001 | 117003 | 117004 | 117009 | 118035-118037 | 118055 the slot started | 118063 not a current member | 118084
    --        | 118085 the type | 118090 no such slot | 118092 taken | 118093 already in it | 118094 | 118095 the pack | 118103.
    -- Sets: lesson { LessonID, LessonPlayerID, ClubID, PackID, PackLeft, PriceCents, BillCents, ChargeID, Slips }, alerts.
    DECLARE myclub, mycoachid, myplace INT UNSIGNED DEFAULT 0;
    DECLARE myslotstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystartl, myendl, mynow DATETIME;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff, myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE myfor INT UNSIGNED DEFAULT IFNULL(_ForMemberID, 0);
    DECLARE myforname VARCHAR(100) DEFAULT '';
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mysource VARCHAR(10) DEFAULT 'member';
    DECLARE myhastype TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytypename VARCHAR(60) DEFAULT '';
    DECLARE myminutes SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mymax TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytypecoach INT UNSIGNED DEFAULT NULL;
    DECLARE myprice INT UNSIGNED DEFAULT 0;
    DECLARE mywhy VARCHAR(10) DEFAULT '';
    DECLARE mybillat, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue, mycancelh SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mynoshow INT UNSIGNED DEFAULT 0;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE mylesson, mylessontype, myplayer, mypack, mycharge, myslips, mybill, mypackprice INT UNSIGNED DEFAULT 0;
    DECLARE mylessonmax TINYINT UNSIGNED DEFAULT 0;
    DECLARE myn INT DEFAULT 0;
    DECLARE myofferlessons, myofferweeks TINYINT UNSIGNED DEFAULT 0;
    DECLARE myhasoffer TINYINT UNSIGNED DEFAULT 0;
    DECLARE mypackleft INT DEFAULT NULL;
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mycoachname VARCHAR(101) DEFAULT '';
    DECLARE mycourt VARCHAR(100) DEFAULT '';
    DECLARE mytoday DATE;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonBook: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    SET mytoday = DATE(mynow);
    SELECT s.`ClubID`, IFNULL(s.`CoachUserID`, 0), IFNULL(s.`PlaceID`, 0), s.`Status`, s.`StartLocal`, s.`EndLocal`
        INTO myclub, mycoachid, myplace, myslotstatus, mystartl, myendl
        FROM `LessonSlots` s WHERE s.`SlotID` = IFNULL(_SlotID, 0) LIMIT 1;
    IF myslotstatus IS NULL THEN
        SELECT 118090 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 118090 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR (mycoach = 1 AND mycoachid = _UserID), 1, 0);
    IF myfor > 0 THEN
        CALL `MemberAccessCheck`(_UserID, myfor, mylevel, mymemberclub);
    END IF;
    IF myfor = 0 OR (mystaff = 0 AND (mylevel NOT IN ('own', 'full') OR mymemberclub <> myclub)) THEN
        SELECT 118103 AS exit_code; LEAVE MyProc;
    END IF;
    SET mysource = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 'member', 'staff');
    CALL `ClubFeatureWriteCheck`(myclub, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myslotstatus <> 'open' THEN
        SELECT 118090 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LessonCoachCheck`(myclub, mycoachid, myok);
    IF myok = 0 THEN
        SELECT 118084 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`))), 100), m.`BirthDate` INTO myforname, mybirth
        FROM `ClubMembers` m
        WHERE m.`MemberID` = myfor AND m.`ClubID` = myclub AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()) LIMIT 1;
    IF myforname = '' THEN
        SELECT 118063 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 1, t.`Name`, t.`Minutes`, t.`MaxPlayers`, t.`CoachUserID`, t.`PriceCents` INTO myhastype, mytypename, myminutes, mymax, mytypecoach, myprice
        FROM `LessonTypes` t WHERE t.`TypeID` = IFNULL(_TypeID, 0) AND t.`ClubID` = myclub AND t.`Active` = 1 LIMIT 1;
    IF myhastype = 0 OR (mytypecoach IS NOT NULL AND mytypecoach <> mycoachid) OR myminutes > TIMESTAMPDIFF(MINUTE, mystartl, myendl) THEN
        SELECT 118085 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystartl <= mynow THEN
        SELECT 118055 AS exit_code; LEAVE MyProc;
    END IF;
    -- a minor: the coach's clearance on the lesson's day (rules of tasks 21 and 25)
    IF mybirth IS NULL OR mybirth > DATE(mystartl) - INTERVAL 18 YEAR THEN
        CALL `LessonCoachMinorsOk`(myclub, mycoachid, DATE(mystartl), myok, mywhy);
        IF myok = 0 THEN
            SELECT 118094 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF IFNULL(_PackID, 0) > 0 AND IFNULL(_OfferID, 0) > 0 THEN
        SELECT 118095 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_OfferID, 0) > 0 THEN
        SELECT 1, po.`Lessons`, po.`ValidWeeks`, po.`PriceCents` INTO myhasoffer, myofferlessons, myofferweeks, mypackprice
            FROM `LessonPackOffers` po WHERE po.`OfferID` = _OfferID AND po.`TypeID` = _TypeID AND po.`Active` = 1 LIMIT 1;
        IF myhasoffer = 0 OR DATE(mystartl) > mytoday + INTERVAL myofferweeks WEEK THEN
            SELECT 118095 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `LessonSettingsRead`(myclub, mybillat, mydue, mycancelh, mylaterule, mynoshow);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mycoachname FROM `Users` u WHERE u.`UserID` = mycoachid;
    SELECT p.`Name` INTO mycourt FROM `Places` p WHERE p.`PlaceID` = myplace;
    START TRANSACTION;
    -- THE LOCKS: the slot (one lesson in it, its seats counted once) and the member (one pack count at a time)
    SELECT s.`SlotID` INTO mylock FROM `LessonSlots` s WHERE s.`SlotID` = _SlotID AND s.`Status` = 'open' FOR UPDATE;
    IF mylock = 0 THEN
        ROLLBACK;
        SELECT 118090 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = myfor FOR UPDATE;
    SELECT l.`LessonID`, l.`TypeID`, l.`MaxPlayers` INTO mylesson, mylessontype, mylessonmax
        FROM `Lessons` l WHERE l.`SlotID` = _SlotID AND l.`Live` = 1 LIMIT 1;
    IF mylesson > 0 THEN
        IF EXISTS (SELECT 1 FROM `LessonPlayers` lp WHERE lp.`LessonID` = mylesson AND lp.`MemberID` = myfor AND lp.`Live` = 1) THEN
            ROLLBACK;
            SELECT 118093 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(*) INTO myn FROM `LessonPlayers` lp WHERE lp.`LessonID` = mylesson AND lp.`Live` = 1;
        IF mylessontype <> _TypeID OR myn >= mylessonmax THEN
            ROLLBACK;
            SELECT 118092 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        INSERT INTO `Lessons` (`ClubID`, `SlotID`, `CoachUserID`, `CoachName`, `TypeID`, `TypeName`, `Minutes`, `MaxPlayers`, `PlaceID`,
                `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `Status`, `Live`)
            VALUES (myclub, _SlotID, mycoachid, IFNULL(mycoachname, ''), _TypeID, mytypename, myminutes, mymax, NULLIF(myplace, 0),
                mystartl, mystartl + INTERVAL myminutes MINUTE, CONVERT_TZ(mystartl, 'Europe/Zagreb', 'UTC'),
                CONVERT_TZ(mystartl + INTERVAL myminutes MINUTE, 'Europe/Zagreb', 'UTC'), 'booked', 1);
        SET mylesson = LAST_INSERT_ID();
    END IF;
    -- THE MONEY: a pack held, a pack bought now, or a single lesson
    IF IFNULL(_PackID, 0) > 0 THEN
        SELECT pk.`PackID` INTO mypack FROM `LessonPacks` pk
            WHERE pk.`PackID` = _PackID AND pk.`MemberID` = myfor AND pk.`TypeID` = _TypeID AND pk.`Status` = 'active'
              AND pk.`Used` < pk.`Lessons` AND pk.`ValidUntil` >= DATE(mystartl) FOR UPDATE;
        IF mypack = 0 THEN
            ROLLBACK;
            SELECT 118095 AS exit_code; LEAVE MyProc;
        END IF;
        UPDATE `LessonPacks` SET `Used` = `Used` + 1 WHERE `PackID` = mypack;
        SET myprice = 0;
    ELSEIF myhasoffer = 1 THEN
        INSERT INTO `LessonPacks` (`ClubID`, `MemberID`, `TypeID`, `OfferID`, `Name`, `Lessons`, `Used`, `PriceCents`, `ValidUntil`, `Status`,
                `Source`, `BoughtByUserID`, `BoughtByName`)
            VALUES (myclub, myfor, _TypeID, _OfferID, LEFT(CONCAT('Paket ', myofferlessons, ' × ', mytypename), 100), myofferlessons, 1,
                mypackprice, mytoday + INTERVAL myofferweeks WEEK, 'active', mysource, _UserID, IFNULL(mybyname, ''));
        SET mypack = LAST_INSERT_ID();
        IF mypackprice > 0 THEN
            CALL `LessonChargeMake`(myfor, DATE_FORMAT(mytoday, '%Y%m'), LEFT(CONCAT('Paket ', myofferlessons, ' × ', mytypename), 80), mypackprice,
                mydue, _UserID, IFNULL(mybyname, ''), mycharge, myslips);
            IF mycharge > 0 THEN
                UPDATE `LessonPacks` SET `ChargeID` = mycharge WHERE `PackID` = mypack;
            END IF;
        END IF;
        SET myprice = 0;
    END IF;
    SET mybill = IF(mypack = 0 AND mybillat = 'booking', myprice, 0);
    INSERT INTO `LessonPlayers` (`LessonID`, `MemberID`, `ForName`, `Status`, `Live`, `Source`, `BookedByUserID`, `BookedByName`, `PackID`,
            `PriceCents`, `BillCents`)
        VALUES (mylesson, myfor, myforname, 'booked', 1, mysource, _UserID, IFNULL(mybyname, ''), NULLIF(mypack, 0), myprice, mybill);
    SET myplayer = LAST_INSERT_ID();
    IF mybill > 0 THEN
        CALL `LessonPlayerBill`(myplayer, _UserID, IFNULL(mybyname, ''), '', myn);
        SET myslips = myslips + myn;
    END IF;
    -- the coach is told (not when the coach booked it)
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF mycoachid <> _UserID THEN
        SET myhr = LEFT(CONCAT('Rezerviran sat: ', myforname, ', ', mytypename, ', ', ELT(WEEKDAY(mystartl) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ',
                   DATE_FORMAT(mystartl, '%e.%c. %H:%i'), IF(IFNULL(mycourt, '') = '', '', CONCAT(' (', mycourt, ')'))), 255);
        SET myen = LEFT(CONCAT('Lesson booked: ', myforname, ', ', mytypename, ', ', ELT(WEEKDAY(mystartl) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ',
                   DAY(mystartl), ' ', ELT(MONTH(mystartl), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ',
                   DATE_FORMAT(mystartl, '%H:%i'), IF(IFNULL(mycourt, '') = '', '', CONCAT(' (', mycourt, ')'))), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT u.`UserID`, _UserID, 'lesson_booked', mylesson, IF(u.`LangID` = 5, myhr, myen)
            FROM `Users` u WHERE u.`UserID` = mycoachid AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    END IF;
    COMMIT;
    IF mypack > 0 THEN
        SELECT pk.`Lessons` - pk.`Used` INTO mypackleft FROM `LessonPacks` pk WHERE pk.`PackID` = mypack;
    END IF;
    SELECT 'lesson' AS _set, mylesson AS `LessonID`, myplayer AS `LessonPlayerID`, myclub AS `ClubID`, NULLIF(mypack, 0) AS `PackID`,
           mypackleft AS `PackLeft`, lp.`PriceCents`, lp.`BillCents`, lp.`ChargeID`, mycharge AS `PackChargeID`, myslips AS `Slips`
        FROM `LessonPlayers` lp WHERE lp.`LessonPlayerID` = myplayer;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'lesson_booked' AND n.`RefID` = mylesson AND n.`FromUserID` <=> _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
