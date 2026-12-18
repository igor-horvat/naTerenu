USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalGroupStatus`;
DELIMITER $$
CREATE PROCEDURE `MedicalGroupStatus`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- THE ROSTER'S MEDICAL ICONS (PLAN §4.11 step 4, §2.2 "the group's roster with status icons"; task 20): the status of
    -- every member NOW in the group, for the president, the secretary and the group's coaches (MedicalStaffAccess /
    -- MedicalVisibleFill). LOGGED ONCE PER LIST OPENED (PLAN §5.8): one 'list' row, context 'roster', the members its
    -- subjects (the caller's own children dropped). Anybody else with a role in the club -- the treasurer, a team manager,
    -- another group's coach -- gets `my.CanSee 0` and no rows (no log: nothing was shown); no role at all: 117881 (403).
    -- Sets: my { CanSee, Role }, members [{ MemberID, Status, Icon, FitUntil, DueBy, DaysLeft, Unconfirmed }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myhasrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalGroupStatus: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT g.`ClubID` FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID), 0);
    IF myclub = 0 THEN
        SELECT 117881 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalStaffAccess`(_UserID, myclub, myrole, myhasrole, mystatus);
    IF myhasrole = 0 THEN
        SELECT 117881 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole = '' OR (myrole = 'coach' AND NOT EXISTS (SELECT 1 FROM `tmpMedGroups` t WHERE t.`GroupID` = _GroupID)) THEN
        SELECT 'my' AS _set, 0 AS `CanSee`, '' AS `Role`;
        SELECT 'members' AS _set, 0 AS `MemberID` FROM DUAL WHERE 1 = 0;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalVisibleFill`(myclub, myrole);
    CALL `MedicalMembersReset`();
    INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
        SELECT mg.`MemberID` FROM `MemberGroups` mg INNER JOIN `tmpMedVisible` v ON v.`MemberID` = mg.`MemberID`
        WHERE mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL;
    CALL `MedicalStatusFill`(myclub, mytoday);
    CALL `SensitiveSubjectsReset`();
    INSERT INTO `tmpSensSubjects` (`MemberID`) SELECT t.`MemberID` FROM `tmpMedStatus` t;
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', 'list', 'roster', _GroupID, NULL, NULL, _Session);
    SELECT 'my' AS _set, 1 AS `CanSee`, myrole AS `Role`;
    SELECT 'members' AS _set, t.`MemberID`, t.`Status`, t.`Icon`, t.`FitUntil`, t.`DueBy`, t.`DaysLeft`, t.`Unconfirmed`
        FROM `tmpMedStatus` t ORDER BY t.`MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
