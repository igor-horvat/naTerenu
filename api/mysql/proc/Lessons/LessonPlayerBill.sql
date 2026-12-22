USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonPlayerBill`;
DELIMITER $$
CREATE PROCEDURE `LessonPlayerBill`(
    IN  _LessonPlayerID INT UNSIGNED,
    IN  _ByUserID       INT UNSIGNED,
    IN  _ByName         VARCHAR(101),
    IN  _Reason         VARCHAR(300),      -- why an old charge goes (the cancel's or the mark's words)
    OUT _Slips          INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 72, PLAN §4.19 step 5): A PLAYER'S OWN LESSON CHARGE FOLLOWS WHAT THE PLAYER OWES (LessonPlayers.BillCents),
    -- inside the caller's transaction (LessonBook, LessonCancel, LessonMark), as CourtBookingBill does for a booking:
    --   no charge yet and something owed   -> one is made (LessonChargeMake: 'Privatni sat 60 min, 22.12. 17:00-18:00')
    --   its charge is live, another amount -> it goes (CourtChargeDrop: what was paid becomes the member's credit) and, when
    --                                         something is still owed (the late rule's half), a new one ('…, kasno otkazano')
    -- A lesson from a pack owes nothing here (BillCents 0: the pack's one charge carries it). A charge the treasurer cancelled or
    -- wrote off stays as it is (forgiven). Selects nothing.
    DECLARE mymember, mycharge, mynew, mybill, myamount, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mylate TINYINT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mychstatus VARCHAR(12) DEFAULT NULL;
    DECLARE mystart, myend DATETIME DEFAULT NULL;
    DECLARE mytype VARCHAR(60) DEFAULT '';
    DECLARE myname VARCHAR(80) DEFAULT '';
    DECLARE mybillat, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue, mycancelh SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mynoshow INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Slips = 0;
    SELECT IFNULL(lp.`MemberID`, 0), IFNULL(lp.`ChargeID`, 0), lp.`BillCents`, lp.`CancelLate`, l.`StartLocal`, l.`EndLocal`, l.`TypeName`, l.`ClubID`
        INTO mymember, mycharge, mybill, mylate, mystart, myend, mytype, myclub
        FROM `LessonPlayers` lp INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID`
        WHERE lp.`LessonPlayerID` = _LessonPlayerID LIMIT 1;
    IF mymember = 0 THEN
        LEAVE MyProc;
    END IF;
    IF mycharge > 0 THEN
        SELECT ch.`PlanNo`, ch.`AmountCents`, ch.`Status` INTO myplanno, myamount, mychstatus FROM `Charges` ch WHERE ch.`ChargeID` = mycharge LIMIT 1;
        IF IFNULL(mychstatus, '') NOT IN ('open', 'partly', 'paid') OR myplanno NOT BETWEEN 9001 AND 9999 OR myamount = mybill THEN
            LEAVE MyProc;
        END IF;
        CALL `CourtChargeDrop`(mycharge, _Reason, _ByUserID, _ByName);
        UPDATE `LessonPlayers` SET `ChargeID` = NULL WHERE `LessonPlayerID` = _LessonPlayerID;
    END IF;
    IF mybill > 0 THEN
        CALL `LessonSettingsRead`(myclub, mybillat, mydue, mycancelh, mylaterule, mynoshow);
        SET myname = LEFT(CONCAT(LEFT(mytype, 48), ', ', DAY(mystart), '.', MONTH(mystart), '. ', DATE_FORMAT(mystart, '%H:%i'), '-',
                                 DATE_FORMAT(myend, '%H:%i'), IF(mylate = 1, ', kasno otkazano', '')), 80);
        CALL `LessonChargeMake`(mymember, DATE_FORMAT(mystart, '%Y%m'), myname, mybill, mydue, _ByUserID, _ByName, mynew, _Slips);
        IF mynew > 0 THEN
            UPDATE `LessonPlayers` SET `ChargeID` = mynew WHERE `LessonPlayerID` = _LessonPlayerID;
        END IF;
    END IF;
END $$

DELIMITER ;
