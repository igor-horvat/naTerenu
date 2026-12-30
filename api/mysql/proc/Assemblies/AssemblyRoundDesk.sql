USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyRoundDesk`;
DELIMITER $$
CREATE PROCEDURE `AssemblyRoundDesk`(
    IN  _UserID  INT UNSIGNED,
    IN  _VoteID  INT UNSIGNED,          -- a round (Votes.Mode 'round')
    OUT _Session INT UNSIGNED,
    OUT _ClubID  INT UNSIGNED,
    OUT _Code    INT                    -- 0 | 118267 no such round for you (403) | 118266 not the desk (403) | ClubWriteCheck's
)
MyProc:BEGIN
    -- WHO WORKS A ROUND AT THE DESK (task 82; PLAN §4.27 step 2): the round's session's desk (AssemblyAccess _Desk), then
    -- ClubWriteCheck. Internal: selects nothing.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myparent, myclub INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Session = 0; SET _ClubID = 0; SET _Code = 118267;
    SELECT v.`ParentVoteID` INTO myparent FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Mode` = 'round' LIMIT 1;
    IF IFNULL(myparent, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `AssemblyAccess`(_UserID, myparent, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SET _Code = mycode; LEAVE MyProc;
    END IF;
    IF mydesk = 0 THEN
        SET _Code = 118266; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    SET _Session = myparent; SET _ClubID = myclub; SET _Code = mycode;
END $$

DELIMITER ;
