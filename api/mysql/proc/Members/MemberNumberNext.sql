USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberNumberNext`;
DELIMITER $$
CREATE PROCEDURE `MemberNumberNext`(
    IN  _ClubID   INT UNSIGNED,
    IN  _Wanted   INT UNSIGNED,      -- 0 = the next free number; > 0 = this one (the club's old number: the import, a hand entry)
    OUT _MemberNo INT UNSIGNED       -- 0 = the wanted number is taken
)
MyProc:BEGIN
    -- THE MEMBER NUMBER (PLAN §4.1 step 2: "the club's own, next free, never reused") -- THE one
    -- place a number is given. MUST BE CALLED INSIDE THE CALLER'S TRANSACTION: the counter's row is
    -- written first, so its lock is held until the member's row is committed and two parallel
    -- inserts cannot get the same number (the second waits, then counts on).
    --   * next free: LastNo + 1. The counter only goes up, so the number of a member who left (the
    --     row stays) or of an insert that failed afterwards is never given again.
    --   * a wanted number: free -> taken, and the counter jumps to it when it is higher; taken -> 0.
    -- Internal: no transaction of its own, selects nothing.
    SET _MemberNo = 0;
    IF IFNULL(_Wanted, 0) = 0 THEN
        INSERT INTO `MemberCounters` (`ClubID`, `LastNo`) VALUES (_ClubID, 1)
            ON DUPLICATE KEY UPDATE `LastNo` = `LastNo` + 1;
        SELECT `LastNo` INTO _MemberNo FROM `MemberCounters` WHERE `ClubID` = _ClubID;
    ELSE
        INSERT INTO `MemberCounters` (`ClubID`, `LastNo`) VALUES (_ClubID, _Wanted)
            ON DUPLICATE KEY UPDATE `LastNo` = GREATEST(`LastNo`, _Wanted);
        IF NOT EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND m.`MemberNo` = _Wanted) THEN
            SET _MemberNo = _Wanted;
        END IF;
    END IF;
END $$

DELIMITER ;
