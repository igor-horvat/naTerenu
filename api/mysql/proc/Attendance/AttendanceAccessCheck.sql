USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceAccessCheck`;
DELIMITER $$
CREATE PROCEDURE `AttendanceAccessCheck`(
    IN  _UserID     INT UNSIGNED,
    IN  _EventID    INT UNSIGNED,
    IN  _OccurDate  DATE,             -- the occurrence (its ORIGINAL day)
    OUT _Code       INT,              -- 0 may READ the sheet | 117721 not yours (a 403) | 117707 no such day of it
    OUT _ClubID     INT UNSIGNED,
    OUT _IsBoard    TINYINT UNSIGNED, -- the president or the secretary
    OUT _WriteCode  INT,              -- 0 may WRITE now | 117003 closed | 117004 paused | 117722 cancelled | 117723 not
                                      -- yet (before its day) | 117724 a team manager while the club says no | 117725 a
                                      -- coach after the 7 days
    OUT _Until      DATE              -- the last day a coach may still change it (the occurrence's day + 7)
)
MyProc:BEGIN
    -- WHO READS AND WHO WRITES ONE ATTENDANCE SHEET (PLAN §4.8 "Who" and step 3, §2.1; task 17) -- THE one rule; every
    -- sheet proc calls it with the token's user (attendanceRules.ts sheetAccess is its twin):
    --   READ   the president and the secretary any sheet of the club; a coach or a team manager of ONE of the event's
    --          groups (a joint U11 + U13 training is the U11 coach's sheet too: they stand on the same field). Anybody
    --          else: 117721 (a 403: nobody learns a sheet exists). The treasurer reads none (not a money matter).
    --   WRITE  the occurrence must be there (117707), not cancelled (117722), its day come in Zagreb (117723: a sheet
    --          opens on the day it is held), the club not paused / closed (ClubWriteCheck; setup is fine: the coaches
    --          may start before the parents are invited); then the BOARD any time, a COACH of one of its groups until
    --          the 7th day after the occurrence's day (117725: "after that the secretary"), a TEAM MANAGER as a coach
    --          only while Clubs.ManagersTakeAttendance (117724; PLAN §2.1: off by default).
    -- The occurrence's day is the day it NOW starts on (a moved training counts from its new day).
    -- LEAVES tmpEventOcc HOLDING THAT ONE OCCURRENCE (EventOccurrencesFill) for the caller to read. Internal: INTO only.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mycoachof, mymgrof, mymgrok, mycancelled TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myday, mytoday DATE DEFAULT NULL;
    DECLARE mywc INT DEFAULT 0;
    SET _Code = 0, _ClubID = 0, _IsBoard = 0, _WriteCode = 0, _Until = NULL;
    SELECT e.`ClubID`, c.`ManagersTakeAttendance` INTO _ClubID, mymgrok
        FROM `Events` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID` WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _Code = 117721, _ClubID = 0; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET _IsBoard = IF(mypres = 1 OR mysec = 1, 1, 0);
    SET mycoachof = IF(EXISTS (
        SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE eg.`EventID` = _EventID AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` = 'coach'), 1, 0);
    SET mymgrof = IF(EXISTS (
        SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE eg.`EventID` = _EventID AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` = 'team_manager'), 1, 0);
    IF myrole = 0 OR (_IsBoard = 0 AND mycoachof = 0 AND mymgrof = 0) THEN
        SET _Code = 117721; LEAVE MyProc;
    END IF;
    CALL `EventOccurrencesFill`(0, _EventID, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY);
    DELETE FROM `tmpEventOcc` WHERE NOT (`OccurDate` <=> _OccurDate);
    SELECT o.`Cancelled`, DATE(o.`StartLocal`) INTO mycancelled, myday FROM `tmpEventOcc` o LIMIT 1;
    IF myday IS NULL THEN
        SET _Code = 117707; LEAVE MyProc;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    SET _Until = myday + INTERVAL 7 DAY;
    CALL `ClubWriteCheck`(_ClubID, mywc);
    IF mywc <> 0 THEN
        SET _WriteCode = mywc;
    ELSEIF mycancelled = 1 THEN
        SET _WriteCode = 117722;
    ELSEIF mytoday < myday THEN
        SET _WriteCode = 117723;
    ELSEIF _IsBoard = 1 THEN
        SET _WriteCode = 0;
    ELSEIF mycoachof = 0 AND mymgrok = 0 THEN
        SET _WriteCode = 117724;
    ELSEIF mytoday > _Until THEN
        SET _WriteCode = 117725;
    END IF;
END $$

DELIMITER ;
