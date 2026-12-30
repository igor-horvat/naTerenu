USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteBoardAccess`;
DELIMITER $$
CREATE PROCEDURE `VoteBoardAccess`(
    IN  _UserID INT UNSIGNED,
    IN  _ClubID INT UNSIGNED,
    OUT _Code   INT,               -- 0 | 117001 no standing in the club at all (a 403) | 118225 a club role, not the board (a 403)
    OUT _Status VARCHAR(10),       -- the club's status
    OUT _Pres   TINYINT UNSIGNED,  -- the president: types the statute's rules
    OUT _Enter  TINYINT UNSIGNED,  -- the president or the secretary: the bodies' members, calls a vote, corrects the roll, decides objections
    OUT _Role   VARCHAR(12)        -- president | secretary | treasurer: what an action is made as
)
MyProc:BEGIN
    -- WHO WORKS WITH THE STATUTE'S RULES AND THE VOTES ON THE CLUB'S SIDE (task 80; PLAN §4.25; voteRules.ts boardOf is the twin) --
    -- THE ONE RULE of the Club* / Vote* procs of the board:
    --   * THE BOARD (president, treasurer, secretary) READS the rules, every vote, its roll, its log and its objections;
    --   * THE PRESIDENT types the rules (a draft); ANOTHER BOARD MEMBER confirms them (ClubStatuteConfirm);
    --   * THE PRESIDENT OR THE SECRETARY sets the bodies' members, calls a vote, corrects the roll, decides an objection, cancels;
    --   * a coach or a team manager: 118225; anybody else: 117001 (nobody learns a club exists).
    -- A member and a guardian read their own rows of a vote through VotesMine / VoteMineGet (MemberAccessCheck), never here.
    -- Internal: INTO only, no transaction.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myany TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    SET _Code = 0, _Status = '', _Pres = 0, _Enter = 0, _Role = '';
    IF IFNULL(_UserID, 0) = 0 OR IFNULL(_ClubID, 0) = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myany);
    IF myfound = 0 OR myany = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    IF mypres + mytreas + mysec = 0 THEN
        SET _Code = 118225; LEAVE MyProc;
    END IF;
    SET _Status = IFNULL(mystatus, ''), _Pres = mypres, _Enter = IF(mypres + mysec > 0, 1, 0),
        _Role = IF(mypres = 1, 'president', IF(mysec = 1, 'secretary', 'treasurer'));
END $$

DELIMITER ;
