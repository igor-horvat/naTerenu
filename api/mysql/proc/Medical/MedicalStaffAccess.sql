USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalStaffAccess`;
DELIMITER $$
CREATE PROCEDURE `MedicalStaffAccess`(
    IN  _UserID  INT UNSIGNED,
    IN  _ClubID  INT UNSIGNED,
    OUT _Role    VARCHAR(20),       -- president | secretary | coach | '' (no access to medical data as staff)
    OUT _HasRole TINYINT UNSIGNED,  -- 1 = some club role there (the treasurer, a team manager: a role, but no medical data)
    OUT _Status  VARCHAR(10)        -- the club's status
)
MyProc:BEGIN
    -- WHO SEES MEDICAL DATA AS STAFF (PLAN §2.1, §4.11 "Who"; task 20) -- THE one rule (medicalRules.ts medicalStaffRole is
    -- its twin), in this order: the PRESIDENT and the SECRETARY every current member of the club; a COACH (an active coach
    -- role) the members NOW in the groups that role covers in the current season (tmpMedGroups); NOBODY ELSE -- not the
    -- treasurer, not a team manager (PLAN §4.11: "the treasurer and team managers do not see it"), not our admin (our
    -- admin has no club role and never reaches this). Who of them sees WHICH member is MedicalVisibleFill.
    -- The parents' side is MemberAccessCheck's (own / full; never a helper): MedicalMemberAccess.
    -- Leaves tmpMedGroups (GroupID) filled for a coach (empty otherwise). Internal: INTO only.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr TINYINT UNSIGNED DEFAULT 0;
    SET _Role = '', _HasRole = 0, _Status = '';
    DROP TEMPORARY TABLE IF EXISTS `tmpMedGroups`;
    CREATE TEMPORARY TABLE `tmpMedGroups` (`GroupID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, _Status, mypres, mytreas, mysec, mycoach, mymgr, _HasRole);
    IF myfound = 0 OR _HasRole = 0 THEN
        SET _HasRole = 0; LEAVE MyProc;
    END IF;
    IF mypres = 1 THEN
        SET _Role = 'president';
    ELSEIF mysec = 1 THEN
        SET _Role = 'secretary';
    ELSEIF mycoach = 1 THEN
        SET _Role = 'coach';
        INSERT IGNORE INTO `tmpMedGroups` (`GroupID`)
            SELECT gc.`GroupID` FROM `GroupCoaches` gc
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` AND g.`ClubID` = _ClubID
            INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1
            WHERE r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` = 'coach';
    END IF;
END $$

DELIMITER ;
