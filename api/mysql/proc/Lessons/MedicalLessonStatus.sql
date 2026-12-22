USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalLessonStatus`;
DELIMITER $$
CREATE PROCEDURE `MedicalLessonStatus`(
    IN _UserID   INT UNSIGNED,
    IN _LessonID INT UNSIGNED,
    IN _Session  CHAR(36)
)
MyProc:BEGIN
    -- THE MEDICAL ICONS OF A PRIVATE LESSON'S PLAYERS (PLAN §4.19 step 6, §4.11 step 4: "the attendance sheet" -- the lesson's
    -- Održan / Nije došao shows the certificate's warning as the sheet does; task 72). WHO: the president and the secretary (every
    -- current member, MedicalVisibleFill) and THE LESSON'S OWN COACH (its players: the coach trains them, as a group's coach the
    -- group's); nobody else -- not the treasurer, not another coach. LOGGED ONCE PER OPENING: one 'list' row, context 'lesson', with
    -- the lesson's day, its players as the subjects. Anybody else: my.CanSee 0, no rows, no log.
    -- Codes: 118096 no such lesson for you. Sets: my { CanSee, Role }, members [{ MemberID, Status, Icon, FitUntil, DueBy, DaysLeft,
    --       Unconfirmed }].
    DECLARE myclub, mycoachid INT UNSIGNED DEFAULT 0;
    DECLARE mylstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystartl DATETIME DEFAULT NULL;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myhasrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myanyrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalLessonStatus: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    SELECT l.`ClubID`, IFNULL(l.`CoachUserID`, 0), l.`Status`, l.`StartLocal` INTO myclub, mycoachid, mylstatus, mystartl
        FROM `Lessons` l WHERE l.`LessonID` = IFNULL(_LessonID, 0) LIMIT 1;
    IF mylstatus IS NULL THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalStaffAccess`(_UserID, myclub, myrole, myhasrole, mystatus);
    IF myhasrole = 0 THEN
        SELECT 118096 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole = 'coach' AND mycoachid <> _UserID THEN
        -- MedicalStaffAccess names the role that sees most; a president who also coaches is 'president' there
        SET myrole = '';
    END IF;
    IF myrole = '' THEN
        CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myanyrole);
        IF mycoach = 1 AND mycoachid = _UserID THEN
            SET myrole = 'coach';
        END IF;
    END IF;
    IF myrole = '' THEN
        SELECT 'my' AS _set, 0 AS `CanSee`, '' AS `Role`;
        SELECT 'members' AS _set, 0 AS `MemberID` FROM DUAL WHERE 1 = 0;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalMembersReset`();
    IF myrole = 'coach' THEN
        INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
            SELECT lp.`MemberID` FROM `LessonPlayers` lp INNER JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID`
            WHERE lp.`LessonID` = _LessonID AND lp.`Live` = 1 AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    ELSE
        CALL `MedicalVisibleFill`(myclub, myrole);
        INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
            SELECT lp.`MemberID` FROM `LessonPlayers` lp INNER JOIN `tmpMedVisible` v ON v.`MemberID` = lp.`MemberID`
            WHERE lp.`LessonID` = _LessonID AND lp.`Live` = 1;
    END IF;
    CALL `MedicalStatusFill`(myclub, mytoday);
    CALL `SensitiveSubjectsReset`();
    INSERT INTO `tmpSensSubjects` (`MemberID`) SELECT t.`MemberID` FROM `tmpMedStatus` t;
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', 'list', 'lesson', NULL, NULL, DATE(mystartl), _Session);
    SELECT 'my' AS _set, 1 AS `CanSee`, myrole AS `Role`;
    SELECT 'members' AS _set, t.`MemberID`, t.`Status`, t.`Icon`, t.`FitUntil`, t.`DueBy`, t.`DaysLeft`, t.`Unconfirmed`
        FROM `tmpMedStatus` t ORDER BY t.`MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
