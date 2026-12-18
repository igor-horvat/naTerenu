USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DecisionAccess`;
DELIMITER $$
CREATE PROCEDURE `DecisionAccess`(
    IN  _UserID INT UNSIGNED,
    IN  _ClubID INT UNSIGNED,
    OUT _Code   INT,               -- 0, or 117001: no standing in the club at all (a 403: nobody learns a club exists)
    OUT _Board  TINYINT UNSIGNED,  -- the president, the treasurer or the secretary: EVERY decision (also the board's)
    OUT _Enter  TINYINT UNSIGNED,  -- the president or the secretary: enters decisions (PLAN §4.15 "secretary or president")
    OUT _Role   VARCHAR(12)        -- president | secretary | '' : what an entry is made as
)
MyProc:BEGIN
    -- WHO READS THE REGISTER OF DECISIONS (PLAN §4.15 "Members read the published decisions"; task 24; decisionRules.ts
    -- decisionReader is the twin) -- THE ONE RULE of the Decision* procs:
    --   * the BOARD (president, treasurer, secretary): every decision; the president and the secretary ENTER them;
    --   * a READER sees the decisions with Visibility 'members': any other club role (a coach, a team manager), a MEMBER with
    --     their own account (their own record, not left) and a FULL GUARDIAN of a member who has not left (mama, tata, skrbnik:
    --     they act for the child) -- a member's or a guardian's standing only in a club that is active, paused or closed (never
    --     in requested / setup, as every parent-side read);
    --   * a HELPER (pratnja) and anybody else: 117001.
    -- Internal: INTO only, no transaction.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myany TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mymember TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0, _Board = 0, _Enter = 0, _Role = '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myany);
    IF myfound = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    SET _Board = IF(mypres + mytreas + mysec > 0, 1, 0), _Enter = IF(mypres + mysec > 0, 1, 0),
        _Role = IF(mypres = 1, 'president', IF(mysec = 1, 'secretary', ''));
    IF myany = 0 AND mystatus IN ('active', 'paused') THEN
        SELECT IF(COUNT(*) > 0, 1, 0) INTO mymember
            FROM `ClubMembers` m
            WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()) AND m.`PersonID` IS NOT NULL
              AND (EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = m.`PersonID` AND p.`UserID` = _UserID)
                   OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = _UserID
                                  AND g.`EndedAt` IS NULL AND g.`Level` = 'full'));
    END IF;
    IF myany = 0 AND mymember = 0 THEN
        SET _Code = 117001;
    END IF;
END $$

DELIMITER ;
