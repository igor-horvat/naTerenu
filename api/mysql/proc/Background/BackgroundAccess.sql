USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundAccess`;
DELIMITER $$
CREATE PROCEDURE `BackgroundAccess`(
    IN  _UserID      INT UNSIGNED,
    IN  _ClubID      INT UNSIGNED,
    OUT _Code        INT,              -- 0 | 117001 no role there | 117891 "not found": your role does not see it | 117401 plan
    OUT _Role        VARCHAR(20),      -- president | secretary
    OUT _IsPresident TINYINT UNSIGNED,
    OUT _WriteCode   INT               -- ClubWriteCheck: 0 | 117003 closed | 117004 paused
)
MyProc:BEGIN
    -- WHO SEES CRIMINAL-RECORD DATA (PLAN §2.1, §4.13 step 4 "the president; the secretary only if the president switches that
    -- on"; task 21) -- THE ONE RULE (backgroundRules.ts backgroundRole is its twin): THE PRESIDENT; THE SECRETARY only while
    -- Clubs.SecretarySeesBackground = 1; NOBODY ELSE -- not the treasurer, not a coach (not even about themself here: their
    -- own record is BackgroundMine), not our admin (no club role). Everybody else with a role gets 117891, "nije pronađeno"
    -- (a 403): the screen does not learn whether there is anything to see. An (Uprava) feature: ClubPlanCheck 2.
    -- The BANS are the president's to write (ChildWorkBan*: 117892 for the secretary). Internal: INTO only.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myswitch TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 117001, _Role = '', _IsPresident = 0, _WriteCode = 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT c.`SecretarySeesBackground` INTO myswitch FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    IF mypres = 1 THEN
        SET _Role = 'president', _IsPresident = 1;
    ELSEIF mysec = 1 AND IFNULL(myswitch, 0) = 1 THEN
        SET _Role = 'secretary';
    ELSE
        SET _Code = 117891; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, mycode);
    IF mycode <> 0 THEN
        SET _Code = mycode, _Role = '', _IsPresident = 0; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, _WriteCode);
    SET _Code = 0;
END $$

DELIMITER ;
