USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGoActive`;
DELIMITER $$
CREATE PROCEDURE `ClubGoActive`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- "GO ACTIVE" (PLAN §3.1 step 11): THE PRESIDENT takes the club from 'setup' to 'active' --
    -- from then on invitations, slips, reminders and announcements go to parents
    -- (ClubSendCheck). ONLY WHEN EVERY ● LINE OF THE CHECKLIST THAT CAN BE CHECKED IS GREEN
    -- (ClubChecklistState; 117025 otherwise). Audited by the API ('club.go-active'). Our admin
    -- does the same with AdminClubStatusSet, which asks the same checklist.
    -- Codes: 117001 | 117002 not the president | 117003 closed | 117004 paused |
    --        117026 the club is not in setup | 117025 the checklist is not green.
    -- Sets: club { ClubID, Status, OldStatus }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylines JSON DEFAULT NULL;
    DECLARE myblocking INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'setup' THEN
        SELECT 117026 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubChecklistState`(_ClubID, mylines, myblocking);
    IF myblocking > 0 THEN
        SELECT 117025 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Clubs` SET `Status` = 'active', `StatusAt` = NOW() WHERE `ClubID` = _ClubID AND `Status` = 'setup';
    CALL `SubscriptionStart`(_ClubID, NULL);   -- the free days begin (task 84)
    SELECT 'club' AS _set, _ClubID AS `ClubID`, 'active' AS `Status`, mystatus AS `OldStatus`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
