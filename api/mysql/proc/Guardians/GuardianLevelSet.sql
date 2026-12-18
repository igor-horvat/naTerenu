USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianLevelSet`;
DELIMITER $$
CREATE PROCEDURE `GuardianLevelSet`(
    IN _UserID     INT UNSIGNED,
    IN _GuardianID INT UNSIGNED,
    IN _Level      VARCHAR(10),     -- full | helper
    IN _Relation   VARCHAR(20)      -- NULL / '' = keep
)
MyProc:BEGIN
    -- A GUARDIAN changes a HELPER'S level or relation (PLAN §9 question 9: "a guardian picks
    -- the level when inviting and can change it"). Making a helper a guardian is allowed (the
    -- limit of 6 counts both). A guardian's own level, or another guardian's, is not changed
    -- here (117313): a guardian leaves by removing themself, and only our admin or the
    -- secretary removes one. A helper changes nothing (117302).
    -- Codes: 117305 no such link of a child of yours | 117302 | 117313 | 117311 unknown value.
    -- Sets: changed { GuardianID, PersonID, UserID, Level, Relation }, alerts (guardian_changed).
    DECLARE mychild INT UNSIGNED DEFAULT 0;
    DECLARE myadult INT UNSIGNED DEFAULT 0;
    DECLARE mytargetlevel VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    IF IFNULL(_Level, '') NOT IN ('full', 'helper')
       OR IFNULL(_Relation, '') NOT IN ('', 'mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other') THEN
        SELECT 117311 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT g.`ChildPersonID`, g.`AdultUserID`, g.`Level` INTO mychild, myadult, mytargetlevel
        FROM `Guardians` g WHERE g.`GuardianID` = _GuardianID AND g.`EndedAt` IS NULL LIMIT 1;
    IF IFNULL(mychild, 0) = 0 THEN
        SELECT 117305 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `PersonAccessCheck`(_UserID, mychild, mylevel);
    IF mylevel NOT IN ('full', 'helper') THEN
        SELECT 117305 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel <> 'full' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    IF mytargetlevel = 'full' OR myadult = _UserID THEN
        SELECT 117313 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Guardians` SET `Level` = _Level, `Relation` = IF(IFNULL(_Relation, '') = '', `Relation`, _Relation)
        WHERE `GuardianID` = _GuardianID;
    -- task 18: a helper made a guardian comes into the child's chats (helpers are in none)
    CALL `ChatRosterSyncPerson`(mychild);
    IF _Level <> mytargetlevel THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            VALUES (myadult, _UserID, 'guardian_changed', mychild, _Level);
        SET mynotif = LAST_INSERT_ID();
    END IF;
    SELECT 'changed' AS _set, g.`GuardianID`, g.`ChildPersonID` AS `PersonID`, g.`AdultUserID` AS `UserID`, g.`Level`, g.`Relation`
        FROM `Guardians` g WHERE g.`GuardianID` = _GuardianID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
