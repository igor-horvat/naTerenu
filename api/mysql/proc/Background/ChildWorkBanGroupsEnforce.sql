USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChildWorkBanGroupsEnforce`;
DELIMITER $$
CREATE PROCEDURE `ChildWorkBanGroupsEnforce`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- sensitive-exempt: deletes a banned person's GroupCoaches rows of the current groups with minors (the first step of ChatRosterSync); no ban row is read out or returned
    -- "NE SMIJE RADITI S DJECOM" HOLDS AFTER EVERY ROSTER CHANGE (PLAN §4.13 step 3; task 21): called by ChatRosterSync FIRST
    -- (so in the same call as every proc that moves people, roles or groups), it deletes the GroupCoaches rows of every person
    -- under an OPEN ChildWorkBan of this club in the CURRENT groups with minors (ClubMinorGroupsFill) -- the ban's own removal
    -- (ChildWorkBanCreate goes through here), and a group that got its first minor, a role that came by an invitation or by
    -- "Nova sezona". Earlier seasons keep their rows (history). Idempotent; nothing to do = no work. Internal: no transaction
    -- (the caller's), no result set.
    IF NOT EXISTS (SELECT 1 FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`LiftedAt` IS NULL AND w.`UserID` IS NOT NULL) THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubMinorGroupsFill`(_ClubID, NULL);
    DELETE gc FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = gc.`GroupID` AND t.`Minors` = 1
        WHERE EXISTS (SELECT 1 FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`UserID` = r.`UserID` AND w.`LiftedAt` IS NULL);
END $$

DELIMITER ;
