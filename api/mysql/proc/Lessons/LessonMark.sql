USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonMark`;
DELIMITER $$
CREATE PROCEDURE `LessonMark`(
    IN _UserID   INT UNSIGNED,
    IN _LessonID INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Outcome  VARCHAR(10)            -- held (Održan) | no_show (Nije došao) | '' (taken back)
)
MyProc:BEGIN
    -- AFTER THE LESSON (PLAN §4.19 step 6; task 72): the lesson's COACH -- or the president or the secretary -- marks a player
    -- Održan or Nije došao in one tap, once the lesson has started; a mark can be changed or taken back. THE MONEY follows (lessonRules.ts
    -- markOwes is the twin): billed after it took place (LessonSettings BillAt 'held'), Održan or Nije došao charges the frozen price;
    -- billed at booking the price stays; taken back, a lesson billed after it owes nothing again. A NO-SHOW also owes the club's
    -- no-show fee (NoShowCents: its own charge, 'Nedolazak: Privatni sat 60 min, 22.12. 17:00'), dropped again when the mark goes. A
    -- lesson from a pack never charges here (its lesson was used at booking).
    -- Codes: 118096 no such lesson for you | 117003 | 117004 | 118099 not started, cancelled, or no such player in it.
    -- Sets: player { LessonPlayerID, MemberID, Outcome, BillCents, ChargeID, FeeChargeID, Slips }.
    DECLARE myclub, mycoachid INT UNSIGNED DEFAULT 0;
    DECLARE mylstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystartl, mynow DATETIME;
    DECLARE mytypename VARCHAR(60) DEFAULT '';
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myoutcome VARCHAR(10) DEFAULT IFNULL(_Outcome, '');
    DECLARE mylp, myfee, mynewfee, myprice, myslips, myn INT UNSIGNED DEFAULT 0;
    DECLARE myhaspack TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfeestatus VARCHAR(12) DEFAULT NULL;
    DECLARE mybillat, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue, mycancelh SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mynoshow INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(100) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonMark: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT l.`ClubID`, IFNULL(l.`CoachUserID`, 0), l.`Status`, l.`StartLocal`, l.`TypeName`
        INTO myclub, mycoachid, mylstatus, mystartl, mytypename
        FROM `Lessons` l WHERE l.`LessonID` = IFNULL(_LessonID, 0) LIMIT 1;
    IF mylstatus IS NULL THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR (mypres = 0 AND mysec = 0 AND NOT (mycoach = 1 AND mycoachid = _UserID)) THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    SELECT lp.`LessonPlayerID`, IF(lp.`PackID` IS NULL, 0, 1), lp.`PriceCents`, IFNULL(lp.`FeeChargeID`, 0)
        INTO mylp, myhaspack, myprice, myfee
        FROM `LessonPlayers` lp WHERE lp.`LessonID` = _LessonID AND lp.`MemberID` = IFNULL(_MemberID, 0) AND lp.`Live` = 1 LIMIT 1;
    IF mylstatus <> 'booked' OR mystartl > mynow OR mylp = 0 OR myoutcome NOT IN ('', 'held', 'no_show') THEN
        SELECT 118099 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LessonSettingsRead`(myclub, mybillat, mydue, mycancelh, mylaterule, mynoshow);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    UPDATE `LessonPlayers` SET `Outcome` = myoutcome, `MarkedAt` = IF(myoutcome = '', NULL, UTC_TIMESTAMP()),
            `MarkedByUserID` = IF(myoutcome = '', NULL, _UserID), `MarkedByName` = IF(myoutcome = '', '', IFNULL(myname, '')),
            `BillCents` = IF(myhaspack = 1, 0, IF(myoutcome IN ('held', 'no_show') OR mybillat = 'booking', myprice, 0))
        WHERE `LessonPlayerID` = mylp;
    CALL `LessonPlayerBill`(mylp, _UserID, IFNULL(myname, ''), 'Oznaka sata promijenjena', myslips);
    -- the no-show fee: its own charge while the mark says Nije došao
    IF myfee > 0 THEN
        SELECT ch.`Status` INTO myfeestatus FROM `Charges` ch WHERE ch.`ChargeID` = myfee LIMIT 1;
    END IF;
    IF myoutcome <> 'no_show' AND myfee > 0 THEN
        IF IFNULL(myfeestatus, '') IN ('open', 'partly', 'paid') THEN
            CALL `CourtChargeDrop`(myfee, 'Nedolazak povučen', _UserID, IFNULL(myname, ''));
        END IF;
        UPDATE `LessonPlayers` SET `FeeChargeID` = NULL WHERE `LessonPlayerID` = mylp;
    ELSEIF myoutcome = 'no_show' AND myfee = 0 AND mynoshow > 0 THEN
        CALL `LessonChargeMake`(IFNULL(_MemberID, 0), DATE_FORMAT(mystartl, '%Y%m'),
            LEFT(CONCAT('Nedolazak: ', LEFT(mytypename, 48), ', ', DAY(mystartl), '.', MONTH(mystartl), '. ', DATE_FORMAT(mystartl, '%H:%i')), 80),
            mynoshow, mydue, _UserID, IFNULL(myname, ''), mynewfee, myn);
        SET myslips = myslips + myn;
        IF mynewfee > 0 THEN
            UPDATE `LessonPlayers` SET `FeeChargeID` = mynewfee WHERE `LessonPlayerID` = mylp;
        END IF;
    END IF;
    COMMIT;
    SELECT 'player' AS _set, lp.`LessonPlayerID`, lp.`MemberID`, lp.`Outcome`, lp.`BillCents`, lp.`ChargeID`, lp.`FeeChargeID`, myslips AS `Slips`
        FROM `LessonPlayers` lp WHERE lp.`LessonPlayerID` = mylp;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
