USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChildWorkBanAssignCheck`;
DELIMITER $$
CREATE PROCEDURE `ChildWorkBanAssignCheck`(
    IN  _ClubID INT UNSIGNED,
    OUT _Code   INT                 -- 0 | 117895 a person in tmpBanAssign may not be put into that group now
)
MyProc:BEGIN
    -- sensitive-exempt: answers only "may this person be put into this group with minors now" for an assignment (117895, worded "ask the president"); no ban row, date or kind leaves it
    -- A COACH ASSIGNED TO A GROUP (ClubRoleGroupsSet, ClubGroupCoachesSet; task 21): the caller fills tmpBanAssign (UserID,
    -- GroupID) with the pairs it is about to write. A pair whose person is under an OPEN child-work ban of this club and whose
    -- group has minors (ClubMinorGroupsFill) is refused, the whole call: "ne smije raditi s djecom" is never undone by a click
    -- on Grupe i sezone. (The roster's own net is ChildWorkBanGroupsEnforce.) Internal: INTO only.
    SET _Code = 0;
    IF NOT EXISTS (SELECT 1 FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`LiftedAt` IS NULL AND w.`UserID` IS NOT NULL) THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubMinorGroupsFill`(_ClubID, NULL);
    IF EXISTS (SELECT 1 FROM `tmpBanAssign` a
               INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = a.`GroupID` AND t.`Minors` = 1
               INNER JOIN `ChildWorkBans` w ON w.`ClubID` = _ClubID AND w.`UserID` = a.`UserID` AND w.`LiftedAt` IS NULL) THEN
        SET _Code = 117895;
    END IF;
END $$

DELIMITER ;
