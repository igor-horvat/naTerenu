USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMedicalList`;
DELIMITER $$
CREATE PROCEDURE `ClubMedicalList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,       -- 0 = every group the caller sees
    IN _Status  VARCHAR(12),        -- '' | valid | expiring | expired | missing | unconfirmed
    IN _Export  TINYINT UNSIGNED,   -- 1 = the Excel (logged as 'export')
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- THE LIST OF MEDICAL CERTIFICATES (srv "Uprava -> Liječničke svjedodžbe", the app's ☰ › Liječničke svjedodžbe; PLAN
    -- §4.11 step 7; task 20) -- an (Uprava) feature: ClubPlanCheck(…, 2) through ClubEffectivePlanGet (free now). Per
    -- member: the groups, the status, the exam, "fit until" or "potrebna do", "unio roditelj", the consent tick missing.
    -- Who: the president and the secretary every current member; a coach the members now in their groups (117871 the
    -- treasurer / a team manager; 117001 no role). The counts are for the group filter (before the status filter).
    -- EVERY LOOK IS LOGGED: 'list' (context 'list') or with _Export 1 'export' (context 'export'), the members returned its
    -- subjects. Sets: my, groups (what the caller may filter by), counts, members, club { ShortName }.
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myhasrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myplan INT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myfilter VARCHAR(12) DEFAULT IFNULL(_Status, '');
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMedicalList: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    CALL `MedicalStaffAccess`(_UserID, _ClubID, myrole, myhasrole, mystatus);
    IF myhasrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrole = '' THEN
        SELECT 117871 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, myplan);
    IF myplan <> 0 THEN
        SELECT myplan AS exit_code; LEAVE MyProc;
    END IF;
    IF myfilter NOT IN ('', 'valid', 'expiring', 'expired', 'missing', 'unconfirmed') THEN
        SELECT 117884 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_GroupID, 0) > 0 AND NOT EXISTS (
            SELECT 1 FROM `ClubGroups` g INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1
            WHERE g.`GroupID` = _GroupID AND g.`ClubID` = _ClubID
              AND (myrole <> 'coach' OR EXISTS (SELECT 1 FROM `tmpMedGroups` t WHERE t.`GroupID` = g.`GroupID`))) THEN
        SELECT 117881 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalVisibleFill`(_ClubID, myrole);
    CALL `MedicalMembersReset`();
    IF IFNULL(_GroupID, 0) > 0 THEN
        INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
            SELECT mg.`MemberID` FROM `MemberGroups` mg INNER JOIN `tmpMedVisible` v ON v.`MemberID` = mg.`MemberID`
            WHERE mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL;
    ELSE
        INSERT INTO `tmpMedMembers` (`MemberID`) SELECT v.`MemberID` FROM `tmpMedVisible` v;
    END IF;
    CALL `MedicalStatusFill`(_ClubID, mytoday);
    SELECT 'counts' AS _set, COUNT(*) AS `Total`,
        CAST(IFNULL(SUM(t.`Status` = 'valid'), 0) AS UNSIGNED) AS `Valid`, CAST(IFNULL(SUM(t.`Status` = 'expiring'), 0) AS UNSIGNED) AS `Expiring`,
        CAST(IFNULL(SUM(t.`Status` = 'expired'), 0) AS UNSIGNED) AS `Expired`, CAST(IFNULL(SUM(t.`Status` = 'missing'), 0) AS UNSIGNED) AS `Missing`,
        CAST(IFNULL(SUM(t.`Status` = 'missing' AND t.`Icon` = 'warn'), 0) AS UNSIGNED) AS `InGrace`,
        CAST(IFNULL(SUM(t.`Unconfirmed` = 1), 0) AS UNSIGNED) AS `Unconfirmed`, CAST(IFNULL(SUM(t.`ConsentMissing` = 1), 0) AS UNSIGNED) AS `ConsentMissing`
        FROM `tmpMedStatus` t;
    IF myfilter = 'unconfirmed' THEN
        DELETE FROM `tmpMedStatus` WHERE `Unconfirmed` = 0;
    ELSEIF myfilter <> '' THEN
        DELETE FROM `tmpMedStatus` WHERE `Status` <> myfilter;
    END IF;
    CALL `SensitiveSubjectsReset`();
    INSERT INTO `tmpSensSubjects` (`MemberID`) SELECT t.`MemberID` FROM `tmpMedStatus` t;
    CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, myrole, 'medical', IF(IFNULL(_Export, 0) = 1, 'export', 'list'),
                                 IF(IFNULL(_Export, 0) = 1, 'export', 'list'), NULLIF(_GroupID, 0), NULL, NULL, _Session);
    SELECT 'my' AS _set, myrole AS `Role`, IF(myrole IN ('president', 'secretary'), 1, 0) AS `IsBoard`, IFNULL(_GroupID, 0) AS `GroupID`, myfilter AS `Status`;
    SELECT 'club' AS _set, c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`
        FROM `ClubGroups` g INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1 AND (myrole <> 'coach' OR EXISTS (SELECT 1 FROM `tmpMedGroups` x WHERE x.`GroupID` = g.`GroupID`))
        ORDER BY g.`Name`;
    SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`, m.`JoinedDate`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg
            INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1
            WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL) AS `Groups`,
        t.`Status`, t.`Icon`, t.`ExamDate`, t.`FitUntil`, t.`DueBy`, t.`DaysLeft`, t.`Months`, t.`Unconfirmed`, t.`ConsentMissing`, t.`EnteredBy`
        FROM `tmpMedStatus` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        ORDER BY FIELD(t.`Status`, 'expired', 'missing', 'expiring', 'valid'), t.`DaysLeft` IS NULL DESC, t.`DaysLeft`, m.`Surname`, m.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
