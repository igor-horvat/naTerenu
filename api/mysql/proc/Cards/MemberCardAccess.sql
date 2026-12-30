USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCardAccess`;
DELIMITER $$
CREATE PROCEDURE `MemberCardAccess`(
    IN  _UserID    INT UNSIGNED,
    IN  _MemberID  INT UNSIGNED,
    OUT _ClubID    INT UNSIGNED,
    OUT _Level     VARCHAR(10),       -- own | full | helper | '' (MemberAccessCheck's, '' outside an active / paused club)
    OUT _Board     TINYINT UNSIGNED,  -- the president or the secretary of the member's club
    OUT _Left      TINYINT UNSIGNED   -- the member has left the club (LeftDate today or before)
)
MyProc:BEGIN
    -- WHO MAY DO WHAT WITH A MEMBER'S CARD (PLAN §4.23 "Who"; task 78) -- THE one rule the card procs ask:
    --   hold the app card          own, full, helper (a parent's side: MemberAccessCheck) in an active / paused club
    --   print / cancel a card      own, full (never a helper), or the board (the president, the secretary) in any status but
    --                              closed -- the club hands cards out at the start of a season, a parent prints one at home
    -- A coach, a team manager and the treasurer hold no card of anybody's; a coach reads the keys of his sheet's members
    -- only through AttendanceCardsGet. Internal: INTO only.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0, _Level = '', _Board = 0, _Left = 0;
    SELECT m.`ClubID`, m.`LeftDate` INTO _ClubID, myleft FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _ClubID = 0; LEAVE MyProc;
    END IF;
    SET _Left = IF(myleft IS NOT NULL AND myleft <= CURDATE(), 1, 0);
    CALL `MemberAccessCheck`(_UserID, _MemberID, _Level, myclub);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF mystatus NOT IN ('active', 'paused') THEN
        SET _Level = '';
    END IF;
    SET _Board = IF(mystatus <> 'closed' AND (mypres = 1 OR mysec = 1), 1, 0);
END $$

DELIMITER ;
