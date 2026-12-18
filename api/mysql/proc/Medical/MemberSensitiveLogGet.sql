USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberSensitiveLogGet`;
DELIMITER $$
CREATE PROCEDURE `MemberSensitiveLogGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- "WHO LOOKED AT MINE" (PLAN §5.8, §4.13 step 4; task 20): every row of the sensitive-data log that covers this member
    -- -- who, as which role, when, what (a roster's icons, the list, the member's page, a check recorded), from which app
    -- -- for the member themself and their guardians (MemberAccessCheck own / full; a club in requested / setup shows
    -- nothing). A helper (pratnja) 117872; anybody else 117501 (403s). Never another member's name: a list's row says
    -- which list (the group, the event), not who else was on it. Set: rows (newest first, at most 200).
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    SELECT c.`Status` INTO mystatus FROM `Clubs` c WHERE c.`ClubID` = myclub;
    IF mylevel = 'helper' THEN
        SELECT 117872 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel NOT IN ('own', 'full') OR IFNULL(mystatus, '') NOT IN ('active', 'paused') THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'member' AS _set, m.`MemberID`, m.`Name`, m.`Surname`, c.`ShortName` AS `ClubName`
        FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    SELECT 'rows' AS _set, l.`LogID`, l.`At`, l.`ByName`, l.`ByRole`, l.`Kind`, l.`Action`, l.`Context`,
        g.`Name` AS `GroupName`, e.`Title` AS `EventTitle`, e.`Kind` AS `EventKind`, l.`OccurDate`, l.`App`
        FROM `SensitiveAccessSubjects` s
        INNER JOIN `SensitiveAccessLog` l ON l.`LogID` = s.`LogID`
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = l.`GroupID`
        LEFT JOIN `Events` e ON e.`EventID` = l.`EventID`
        WHERE s.`MemberID` = _MemberID
        ORDER BY l.`LogID` DESC LIMIT 200;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
