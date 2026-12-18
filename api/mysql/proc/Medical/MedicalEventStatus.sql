USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalEventStatus`;
DELIMITER $$
CREATE PROCEDURE `MedicalEventStatus`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE,             -- the occurrence's ORIGINAL day
    IN _Session   CHAR(36)
)
MyProc:BEGIN
    -- THE MEDICAL ICONS OF AN OCCURRENCE'S LIST (PLAN §4.11 step 4: "the RSVP list and the attendance sheet"; task 20):
    -- the members on the occurrence's list (EventOccMembersFill) and the sheet's guests (Attendance rows of members), each
    -- only when the caller may see that member's medical data (MedicalVisibleFill: the board any current member; a coach
    -- the members now in their groups -- a joint training's other group stays grey). LOGGED ONCE PER LIST OPENED: one
    -- 'list' row, context 'occurrence', with the event and the day. The treasurer, a team manager, a coach of none of the
    -- event's groups: `my.CanSee 0`, no rows, no log. 117882 (403) no such event / no role in its club; 117707 not a day of it.
    -- Sets: my { CanSee, Role }, members [{ MemberID, Status, Icon, FitUntil, DueBy, DaysLeft, Unconfirmed }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myhasrole, myocc TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalEventStatus: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT e.`ClubID` FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL), 0);
    IF myclub = 0 THEN
        SELECT 117882 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalStaffAccess`(_UserID, myclub, myrole, myhasrole, mystatus);
    IF myhasrole = 0 THEN
        SELECT 117882 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole = '' OR (myrole = 'coach' AND NOT EXISTS (
            SELECT 1 FROM `EventGroups` eg INNER JOIN `tmpMedGroups` t ON t.`GroupID` = eg.`GroupID` WHERE eg.`EventID` = _EventID)) THEN
        SELECT 'my' AS _set, 0 AS `CanSee`, '' AS `Role`;
        SELECT 'members' AS _set, 0 AS `MemberID` FROM DUAL WHERE 1 = 0;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccurrencesFill`(0, _EventID, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY);
    DELETE FROM `tmpEventOcc` WHERE NOT (`OccurDate` <=> _OccurDate);
    SET myocc = IF(EXISTS (SELECT 1 FROM `tmpEventOcc`), 1, 0);
    IF myocc = 0 THEN
        SELECT 117707 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccMembersFill`();
    CALL `MedicalVisibleFill`(myclub, myrole);
    CALL `MedicalMembersReset`();
    INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
        SELECT o.`MemberID` FROM `tmpOccMembers` o INNER JOIN `tmpMedVisible` v ON v.`MemberID` = o.`MemberID`;
    INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
        SELECT a.`MemberID` FROM `Attendance` a INNER JOIN `tmpMedVisible` v ON v.`MemberID` = a.`MemberID`
        WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` IS NOT NULL;
    CALL `MedicalStatusFill`(myclub, mytoday);
    CALL `SensitiveSubjectsReset`();
    INSERT INTO `tmpSensSubjects` (`MemberID`) SELECT t.`MemberID` FROM `tmpMedStatus` t;
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', 'list', 'occurrence', NULL, _EventID, _OccurDate, _Session);
    SELECT 'my' AS _set, 1 AS `CanSee`, myrole AS `Role`;
    SELECT 'members' AS _set, t.`MemberID`, t.`Status`, t.`Icon`, t.`FitUntil`, t.`DueBy`, t.`DaysLeft`, t.`Unconfirmed`
        FROM `tmpMedStatus` t ORDER BY t.`MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
