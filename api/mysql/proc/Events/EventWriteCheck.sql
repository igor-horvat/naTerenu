USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventWriteCheck`;
DELIMITER $$
CREATE PROCEDURE `EventWriteCheck`(
    IN  _UserID   INT UNSIGNED,
    IN  _ClubID   INT UNSIGNED,
    IN  _GroupIDs JSON,          -- every group the event has (old and new), e.g. [3, 7]
    OUT _Code     INT            -- 0 may | 117001 no role in that club | 117701 not for these groups
)
MyProc:BEGIN
    -- "MAY THIS USER WRITE AN EVENT OF THESE GROUPS" (PLAN §4.7 "Who", §2.1; task 16) -- THE one rule of the calendar's
    -- writers, called by every proc that makes, changes, cancels or deletes an event and by EventReplySet (the coach's
    -- answer for someone who phoned): the PRESIDENT and the SECRETARY write any event of the club; a COACH (a TEAM
    -- MANAGER too while Clubs.ManagersEditEvents) only an event whose EVERY group is one of theirs (GroupCoaches of an
    -- active role) -- so the coach of U11 cannot touch a joint U11 + U13 training; the secretary can. The treasurer
    -- writes none. calendarRules.ts mayWriteEvent is its twin. Internal: INTO only, selects nothing.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mymgrok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mymissing, mycount INT DEFAULT 0;
    SET _Code = 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    IF mypres = 1 OR mysec = 1 THEN
        LEAVE MyProc;
    END IF;
    IF mycoach = 0 AND mymgr = 0 THEN
        SET _Code = 117701; LEAVE MyProc;
    END IF;
    SET mymgrok = IFNULL((SELECT c.`ManagersEditEvents` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), 0);
    SET mycount = IFNULL(JSON_LENGTH(_GroupIDs), 0);
    IF mycount = 0 THEN
        SET _Code = 117701; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mymissing
        FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
        WHERE NOT EXISTS (SELECT 1 FROM `GroupCoaches` gc
                              INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                              WHERE gc.`GroupID` = j.`id` AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1
                                AND (r.`Role` = 'coach' OR (r.`Role` = 'team_manager' AND mymgrok = 1)));
    IF mymissing > 0 THEN
        SET _Code = 117701;
    END IF;
END $$

DELIMITER ;
